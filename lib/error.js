import chalk from 'chalk'
import path from 'path'

const reportedErrors = new WeakSet()
let globalHandlersInstalled = false

const MAX_STACK_LENGTH = 3500
const MAX_MESSAGE_LENGTH = 1200

const asArray = (value) =>
    Array.isArray(value) ? value : value ? [value] : []

const cleanText = (value = '') => {
    return String(value)
        .replace(
            /(authorization\s*[:=]\s*(?:bearer\s+)?)[^\s,;]+/gi,
            '$1[REDACTED]'
        )
        .replace(
            /((?:api[_-]?key|token|secret|password|passwd|session|cookie)\s*[:=]\s*)[^\s,;]+/gi,
            '$1[REDACTED]'
        )
        .replace(
            /([?&](?:token|key|api_key|apikey|secret|auth)=)[^&\s]+/gi,
            '$1[REDACTED]'
        )
}

const limitText = (value, max) => {
    const text = cleanText(value || '')

    if (text.length <= max) return text

    return `${text.slice(0, max)}\n... [dipotong]`
}

const errorToObject = (error) => {
    if (error instanceof Error) return error

    if (typeof error === 'string') {
        return new Error(error)
    }

    try {
        return new Error(JSON.stringify(error))
    } catch {
        return new Error(String(error))
    }
}

const normalizeSource = (source = 'Unknown') => {
    if (!source) return 'Unknown'

    try {
        if (path.isAbsolute(source)) {
            return path
                .relative(process.cwd(), source)
                .replaceAll('\\', '/')
        }
    } catch {}

    return String(source).replaceAll('\\', '/')
}

const getOwnerJids = () => {
    return [
        ...new Set(
            asArray(global.owner)
                .map((owner) =>
                    String(owner || '').replace(/[^0-9]/g, '')
                )
                .filter(Boolean)
                .map((number) => `${number}@s.whatsapp.net`)
        )
    ]
}

const getContext = (m = null) => {
    const ctx = m?.__errorContext || {}

    return {
        source: ctx.source || 'Unknown',
        type: ctx.type || 'PLUGIN',
        command: ctx.command || m?.command || '-'
    }
}

export const isErrorReported = (error) => {
    return !!(
        error &&
        typeof error === 'object' &&
        reportedErrors.has(error)
    )
}

export const setErrorContext = (m, context = null) => {
    if (!m) return

    Object.defineProperty(m, '__errorContext', {
        value: context || {},
        writable: true,
        configurable: true,
        enumerable: false
    })
}

export async function reportError({
    sock = global.mainSock,
    m = null,
    error,
    source,
    type,
    command
} = {}) {
    const originalError = error

    if (isErrorReported(originalError)) {
        return {
            reported: false,
            duplicate: true
        }
    }

    if (originalError && typeof originalError === 'object') {
        reportedErrors.add(originalError)
    }

    const err = errorToObject(error)
    const context = getContext(m)

    const finalSource = normalizeSource(
        source || context.source
    )

    const finalType =
        type ||
        context.type ||
        'UNKNOWN'

    const finalCommand =
        command ||
        context.command ||
        '-'

    const errorName = limitText(
        err.name || 'Error',
        100
    )

    const errorMessage = limitText(
        err.message || String(err),
        MAX_MESSAGE_LENGTH
    )

    const errorStack = limitText(
        err.stack || `${errorName}: ${errorMessage}`,
        MAX_STACK_LENGTH
    )

    const senderName =
        m?.pushName || '-'

    const senderJid =
        m?.sender || '-'

    const chatJid =
        m?.chat || '-'

    const chatType =
        m?.isGroup
            ? 'GROUP'
            : m
                ? 'PRIVATE'
                : '-'

    const time = new Date().toLocaleString(
        'id-ID',
        {
            timeZone: 'Asia/Jakarta'
        }
    )

    console.error(
        chalk.red.bold(
            `\n[${finalType} ERROR]`
        ) +
        chalk.white(
            `\nSource  : ${finalSource}`
        ) +
        chalk.white(
            `\nCommand : ${finalCommand}`
        ) +
        chalk.white(
            `\nSender  : ${senderName} (${senderJid})`
        ) +
        chalk.white(
            `\nChat    : ${chatType} (${chatJid})`
        ) +
        chalk.white(
            `\nMessage : ${errorMessage}\n`
        )
    )

    console.error(errorStack)

    const owners = getOwnerJids()

    if (
        !sock?.sendMessage ||
        owners.length === 0
    ) {
        return {
            reported: true,
            sent: 0,
            duplicate: false
        }
    }

    const reportText = [
        '🚨 *BOT ERROR REPORT*',
        '',
        `*Type:* ${finalType}`,
        `*Source:* ${finalSource}`,
        `*Command:* ${finalCommand}`,
        `*Time:* ${time} WIB`,
        '',
        `*Sender:* ${senderName}`,
        `*Sender JID:* ${senderJid}`,
        `*Chat:* ${chatType}`,
        `*Chat JID:* ${chatJid}`,
        '',
        `*Error:* ${errorName}`,
        `*Message:* ${errorMessage}`,
        '',
        '*Stack:*',
        errorStack
    ].join('\n')

    let sent = 0

    for (const jid of owners) {
        try {
            await sock.sendMessage(
                jid,
                {
                    text: reportText
                }
            )

            sent++
        } catch (sendError) {
            console.error(
                chalk.red(
                    `[ERROR REPORTER] Gagal mengirim report ke ${jid}:`
                ),
                sendError?.message || sendError
            )
        }
    }

    return {
        reported: true,
        sent,
        duplicate: false
    }
}

export function attachErrorHelper(m, sock) {
    if (!m) return m

    Object.defineProperty(m, 'error', {
        configurable: true,
        enumerable: false,

        value: async (
            error,
            userMessage =
                '❌ Terjadi kesalahan saat menjalankan perintah.'
        ) => {
            const context = getContext(m)

            await reportError({
                sock,
                m,
                error,
                source: context.source,
                type: context.type,
                command: context.command
            })

            if (userMessage) {
                return await m.reply(userMessage)
            }
        }
    })

    return m
}

export function setupGlobalErrorHandlers() {
    if (globalHandlersInstalled) return

    globalHandlersInstalled = true

    process.on(
        'unhandledRejection',
        (error) => {
            reportError({
                error,
                type: 'UNHANDLED_REJECTION',
                source: 'process',
                command: '-'
            }).catch((reporterError) => {
                console.error(
                    '[ERROR REPORTER FAILED]',
                    reporterError
                )
            })
        }
    )

    process.on(
        'uncaughtException',
        (error) => {
            reportError({
                error,
                type: 'UNCAUGHT_EXCEPTION',
                source: 'process',
                command: '-'
            }).catch((reporterError) => {
                console.error(
                    '[ERROR REPORTER FAILED]',
                    reporterError
                )
            })
        }
    )
}