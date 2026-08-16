/**

   * WhatsApp bot base using baileys (@wishkeysocket/baileys)
   * Type 100% Plugins | Modules ESM
   * Creator t.me/jarroffc2
   * Follow https://whatsapp.com/channel/0029VbBoflt4dTnNWXV4zC09

   ** Copyright (©) Jarrxz 2026 **

**/

import '../settings.js';
import fs from 'fs';
import path from 'path';
import chalk from 'chalk';
import { pathToFileURL } from 'url';

import { getGroup, updateData } from '../lib/database.js';
import { reportError, setErrorContext } from '../lib/error.js';

global.plugins = global.plugins || {};

let _pluginCache = null;
let _pluginMap = new Map();
let _regexList = [];
const _fileCache = new Map();
const _pluginMeta = new WeakMap();
let _reloadToken = 0;
let _watcherTimer = null;

const _isValidPlugin = (plugin) =>
  typeof plugin === 'function' &&
  (Array.isArray(plugin.command) ||
    typeof plugin.command === 'string' ||
    plugin.command instanceof RegExp);

const _registerPlugin = (plugin, filePath) => {
  global.plugins[filePath] = plugin;
  _pluginMeta.set(plugin, { filePath });

  const cmd = plugin.command;

  if (Array.isArray(cmd)) {
    for (const c of cmd) {
      if (c) _pluginMap.set(String(c).toLowerCase(), plugin);
    }
  } else if (typeof cmd === 'string') {
    _pluginMap.set(cmd.toLowerCase(), plugin);
  } else if (cmd instanceof RegExp) {
    _regexList.push(plugin);
  }
};

const _getPluginSource = (plugin) => {
  const filePath = _pluginMeta.get(plugin)?.filePath;
  if (!filePath) return 'Unknown plugin';

  return path.relative(process.cwd(), filePath).replaceAll('\\', '/');
};

const _scanDir = async (dir) => {
  const plugins = [];
  if (!fs.existsSync(dir)) return plugins;

  const files = fs.readdirSync(dir);

  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);

    if (stat.isDirectory()) {
      plugins.push(...await _scanDir(filePath));
      continue;
    }

    if (!filePath.endsWith('.js')) continue;

    const cached = _fileCache.get(filePath);

    if (cached && cached.mtime === stat.mtimeMs) {
      plugins.push(cached.plugin);
      _registerPlugin(cached.plugin, filePath);
      continue;
    }

    try {
      const pluginUrl = `${pathToFileURL(filePath).href}?update=${stat.mtimeMs}.${_reloadToken}`;
      const pluginModule = await import(pluginUrl);
      const plugin = pluginModule.default || pluginModule;

      if (_isValidPlugin(plugin)) {
        plugins.push(plugin);
        _fileCache.set(filePath, {
          mtime: stat.mtimeMs,
          plugin,
          folder: path.basename(path.dirname(filePath)),
        });
        _registerPlugin(plugin, filePath);
      } else {
        console.warn(
          chalk.yellow(`[PLUGIN] Dilewati (bukan fungsi / 'command' tidak ada/salah tipe): ${filePath}`),
        );
      }
    } catch (err) {
      await reportError({
        sock: global.mainSock,
        error: err,
        type: 'PLUGIN_LOAD',
        source: filePath,
        command: '-',
      });
    }
  }

  return plugins;
};

export const loadPlugins = async (
  dir = path.join(process.cwd(), 'plugins'),
  forceReload = false,
) => {
  if (_pluginCache && !forceReload) return _pluginCache;

  if (!fs.existsSync(dir)) {
    _pluginCache = [];
    return _pluginCache;
  }

  const plugins = await _scanDir(dir);
  _pluginCache = plugins;
  return plugins;
};

export const reloadPlugins = async () => {
  _pluginCache = null;
  _pluginMap.clear();
  _regexList = [];
  _fileCache.clear();
  global.plugins = {};
  _reloadToken = Date.now();

  return await loadPlugins(path.join(process.cwd(), 'plugins'), true);
};

const POLL_INTERVAL = 3000;

const _getSnapshot = (baseDir) => {
  const snapshot = new Map();
  if (!fs.existsSync(baseDir)) return snapshot;

  const scan = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        scan(fullPath);
      } else if (entry.name.endsWith('.js')) {
        const st = fs.statSync(fullPath);
        snapshot.set(fullPath, `${st.mtimeMs}:${st.size}`);
      }
    }
  };

  scan(baseDir);
  return snapshot;
};

export const startWatcher = () => {

  if (_watcherTimer) return _watcherTimer;

  const baseDir = path.join(process.cwd(), 'plugins');
  let lastSnapshot = _getSnapshot(baseDir);

  _watcherTimer = setInterval(async () => {
    const current = _getSnapshot(baseDir);
    let changed = false;
    let reason = '';

    for (const [filePath, signature] of current) {
      if (!lastSnapshot.has(filePath)) {
        changed = true;
        reason = `+ ${path.basename(filePath)}`;
        break;
      }

      if (lastSnapshot.get(filePath) !== signature) {
        changed = true;
        reason = `~ ${path.basename(filePath)}`;
        break;
      }
    }

    if (!changed) {
      for (const filePath of lastSnapshot.keys()) {
        if (!current.has(filePath)) {
          _fileCache.delete(filePath);
          changed = true;
          reason = `- ${path.basename(filePath)}`;
          break;
        }
      }
    }

    if (!changed) return;

    lastSnapshot = current;

    try {
      await reloadPlugins();
      console.log(
        chalk.cyan(
          `[Plugins] reload (${reason}) — ${_pluginMap.size + _regexList.length} command terdaftar`,
        ),
      );
    } catch (err) {
      await reportError({
        sock: global.mainSock,
        error: err,
        type: 'PLUGIN_RELOAD',
        source: 'src/plugins.js',
        command: '-',
      });
    }
  }, POLL_INTERVAL);

  return _watcherTimer;
};

const checkPermission = (plugin, m, Obj) => {
  const { isOwner, isAdmin, isBotAdmin, isPremium } = Obj;

  if (plugin.owner && !isOwner) {
    return false;
  }

  if (plugin.premium && !isPremium && !isOwner) {
    m.reply(global.mess.vip);
    return false;
  }

  if (plugin.group && !m.isGroup) {
    m.reply(global.mess.group);
    return false;
  }

  if (plugin.private && m.isGroup) {
    m.reply(global.mess.private);
    return false;
  }

  if (plugin.admin && m.isGroup && !isAdmin && !isOwner) {
    m.reply(global.mess.admin);
    return false;
  }

  if (plugin.botadmin && !isBotAdmin) {
    m.reply(global.mess.botAdmin);
    return false;
  }

  if (plugin.noJadiBot && (m.isJadiBot || Obj?.sock?.isJadiBot)) {
    m.reply('Fitur ini tidak bisa digunakan oleh *jadibot*!');
    return false;
  }

  return true;
};

const _withPluginContext = async (plugin, m, context, fn) => {
  const previousContext = m?.__errorContext || {};

  setErrorContext(m, {
    source: _getPluginSource(plugin),
    type: context.type || 'PLUGIN',
    command: context.command || '-',
  });

  try {
    return await fn();
  } finally {
    setErrorContext(m, previousContext);
  }
};

const _runPluginHook = async (plugin, hookName, m, pluginData) => {
  const hook = plugin?.[hookName];
  if (typeof hook !== 'function') return undefined;

  return await _withPluginContext(
    plugin,
    m,
    {
      type: `PLUGIN_${hookName.toUpperCase()}`,
      command: pluginData.command || hookName,
    },
    async () => {
      try {
        return await hook.call(pluginData.sock, m, pluginData);
      } catch (err) {
        await reportError({
          sock: pluginData.sock,
          m,
          error: err,
          type: `PLUGIN_${hookName.toUpperCase()}`,
          source: _getPluginSource(plugin),
          command: pluginData.command || hookName,
        });

        return undefined;
      }
    },
  );
};

const _runPlugin = async (plugin, m, pluginData, label) => {
    const source = plugin.__file || label;

    try {
        const allowed = checkPermission(plugin, m, pluginData);
        if (!allowed) return;

        m.__pluginFile = source;
        m.__pluginCommand = pluginData.command || label;

        await plugin(m, pluginData);

    } catch (error) {
        await reportError({
            sock: pluginData.sock,
            m,
            error,
            type: 'PLUGIN',
            source,
            command: pluginData.command || label
        });

        try {
            await m.reply(
                '❌ Terjadi kesalahan saat menjalankan perintah.'
            );
        } catch {}

    } finally {
        delete m.__pluginFile;
        delete m.__pluginCommand;
    }
};

export const handleMessage = async (m, sock, commandText, Obj) => {
  if (!_pluginCache) await loadPlugins();

  const { prefix: usedPrefix, ...restOfObj } = Obj;
  const hookData = { sock, usedPrefix, ...restOfObj };

  for (const plugin of _pluginCache) {
    await _runPluginHook(plugin, 'all', m, hookData);
  }


  for (const plugin of _pluginCache) {
    const shouldStop = await _runPluginHook(plugin, 'before', m, hookData);
    if (shouldStop) return;
  }

  const rawText = m.text || '';

  for (const plugin of _pluginCache) {
    if (!(plugin.customPrefix instanceof RegExp)) continue;

    plugin.customPrefix.lastIndex = 0;
    const match = rawText.match(plugin.customPrefix);
    if (!match) continue;

    const baseCommand = match[0];
    const codeText = rawText.slice(baseCommand.length).trim();
    const pluginData = {
      ...Obj,
      sock,
      usedPrefix: '',
      command: baseCommand,
      text: codeText,
      args: codeText.split(/ +/).filter(Boolean),
    };

    await _runPlugin(plugin, m, pluginData, `customPrefix '${baseCommand}'`);
    return;
  }

  if (typeof commandText !== 'string' || commandText.length === 0) return;

  let plugin = _pluginMap.get(commandText.toLowerCase());

  if (!plugin) {
    plugin = _regexList.find((candidate) => {
      try {
        candidate.command.lastIndex = 0;
        return candidate.command.test(commandText);
      } catch {
        return false;
      }
    });
  }

  if (!plugin) return;

  const pluginData = { sock, usedPrefix, ...restOfObj };
  await _runPlugin(plugin, m, pluginData, `'${commandText}'`);
};

export const getPluginStats = () => {
  const baseDir = path.join(process.cwd(), 'plugins');
  if (!fs.existsSync(baseDir)) {
    return { totalCategory: 0, totalFiles: 0, data: [] };
  }

  const folders = fs
    .readdirSync(baseDir)
    .filter((folder) => fs.statSync(path.join(baseDir, folder)).isDirectory());

  const result = [];
  let totalFiles = 0;

  for (const folder of folders) {
    const files = fs
      .readdirSync(path.join(baseDir, folder))
      .filter((file) => file.match(/\.(js|mjs|cjs)$/));

    totalFiles += files.length;
    result.push({ category: folder, count: files.length });
  }

  result.sort((a, b) => a.category.localeCompare(b.category));
  return { totalCategory: folders.length, totalFiles, data: result };
};

export const getMenuData = () => {
  const baseDir = path.join(process.cwd(), 'plugins');
  if (!fs.existsSync(baseDir)) return {};

  const result = {};

  for (const [filePath, cache] of _fileCache.entries()) {
    const folder = path.basename(path.dirname(filePath));
    const plugin = cache.plugin;

    const cmd =
      (Array.isArray(plugin?.command)
        ? plugin.command[0]
        : typeof plugin?.command === 'string'
          ? plugin.command
          : null) ||
      (Array.isArray(plugin?.help) ? plugin.help[0] : plugin?.help) ||
      null;

    if (!cmd) continue;
    if (!result[folder]) result[folder] = [];

    result[folder].push(cmd);
  }

  return result;
};

export const handleGroupUpdate = async (update, sock) => {
  if (!_pluginCache) await loadPlugins();

  for (const plugin of _pluginCache) {
    if (typeof plugin.onGroupUpdate !== 'function') continue;

    try {
      await plugin.onGroupUpdate(update, { sock, getGroup, updateData });
    } catch (err) {
      await reportError({
        sock,
        error: err,
        type: 'PLUGIN_GROUP_UPDATE',
        source: _getPluginSource(plugin),
        command: 'onGroupUpdate',
      });
    }
  }
};
