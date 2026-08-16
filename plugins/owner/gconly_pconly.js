
const handler = async (m, { sock, reply, args, command, usedPrefix, updateData }) => {

  let status = (args[0] || "").toLowerCase();
  if (!["on", "off"].includes(status)) {
    return reply(`Contoh: ${usedPrefix + command} on/off`)
  }

  const isEnable = status === "on"
  const dbValue = isEnable ? 1 : 0

  try {
    if (command === "pconly") {
      global.pconly = isEnable
      await updateData('settings', 'bot', 'pconly', dbValue)

      if (isEnable) {
        global.gconly = false
        await updateData('settings', 'bot', 'gconly', 0)
      }
    } 
    
    else if (command === "gconly") {
      global.gconly = isEnable
      await updateData('settings', 'bot', 'gconly', dbValue)

      if (isEnable) {
        global.pconly = false
        await updateData('settings', 'bot', 'pconly', 0)
      }
    }

      m.reply(`Mode *${command.toUpperCase()}* berhasil di${isEnable ? 'aktifkan' : 'matikan'}`)

  } catch (e) {
    console.error(e)
    reply('Gagal menyimpan ke database.')
  }
}

handler.command = ["pconly", "gconly"]
handler.owner = true
handler.noJadiBot = true

export default handler