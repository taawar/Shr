import axios from 'axios';
function fburl(txt) {
  const regex = /https?:\/\/(?:(?:www|web|m)\.)?facebook\.com\/(?:share\/[rpv]\/[A-Za-z0-9_-]+|reel\/\d+|watch\/?\?v=\d+|[^?\s]+\/videos\/\d+)/i;

  const match = String(txt || "").match(regex);
  return match?.[0] || null;
}
let handler = async (m, { sock, command, usedPrefix, text }) => {
  try {
    if (!text)
      return m.reply(
        `*Download media dari facebook *(TIDAK SUPPORT FOTO)*\ncontoh: ${usedPrefix + command} https://www.facebook.com/share/r/196dJ6XvoT/?mibextid=D5vuiz `,
      );
    const fbUrl = fburl(text);
    if (!fbUrl) {
      return m.reply(`Link yang anda masukkan tidak valid`);
    }
    const fb = new Facebook();
    await m.react('⏱️');
    let data = await fb.download(fbUrl);
    let down = data?.quality?.sd ? data?.quality?.sd : data?.quality?.hd;
    console.log(data);

    await sock.sendMessage(
      m.chat,
      {
        video: { url: down },
        caption: `Ｆａｃｅｂｏｏｋ ｄｏｗｎｌｏａｄｅｒ\n* Title: ${data.title}\n* Duration: ${data.duration}(${data.fduration})\n* Quality: SD`,
      },
      { quoted: m },
    );
    await m.react('✅');
  } catch (err) {
    await m.error(
      err,
      'gagal mendownload media di FB, silahkan coba lagi nanti',
    );
  }
};
handler.command = ["facebook", "fb"];
export default handler;

class Facebook {
  constructor() {
    this.cookies = "";
    this.ua = "";
  }

  download = async (url) => {
    try {
      const headers = {
        "sec-fetch-user": "?1",
        "sec-ch-ua-mobile": "?0",
        "sec-fetch-site": "none",
        "sec-fetch-dest": "document",
        "sec-fetch-mode": "navigate",
        "cache-control": "max-age=0",
        authority: "www.facebook.com",
        "upgrade-insecure-requests": "1",
        "accept-language": "en-GB,en;q=0.9",
        "sec-ch-ua": '"Google Chrome";v="89", "Chromium";v="89", ";Not A Brand";v="99"',
        "user-agent": this.ua || "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/89.0.4389.114 Safari/537.36",
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        cookie: this.cookies || "",
      };

      const { data } = await axios.get(url, { headers });
      const extract = data.replace(/&quot;/g, '"').replace(/&amp;/g, "&");

      const externalUrl = this.match(
        extract,
        /"__typename":"ExternalWebLink","url":"(https:\\\/\\\/[^"]+)"/
      )?.[1]?.replace(/\\\//g, "/");

      const comments =
        this.matchAll(
          extract,
          /"author":\{"__typename":"User","id":"(.*?)","name":"(.*?)".*?"body":\{"text":"(.*?)"/g
        )?.map((parts) => ({
          author: { id: parts[1], name: parts[2] },
          text: this.cleanText(parts[3]),
        })) || [];

      const durationMs = Number(
        this.match(extract, /"playable_duration_in_ms":(\d+)/)?.[1]
      );

      const title =
        this.match(extract, /<meta\sname="description"\scontent="(.*?)"/)?.[1] ||
        this.match(extract, /<title>(.*?)<\/title>/)?.[1] ||
        "";

      const thumbnail =
        this.parseString(
          this.match(extract, /"preferred_thumbnail":{"image":{"uri":"(.*?)"/)?.[1]
        ) || "";

      const sdUrl = this.parseString(
        this.match(
          extract,
          /"browser_native_sd_url":"(.*?)"/,
          /sd_src\s*:\s*"([^"]*)"/
        )?.[1]
      );

      const hdUrl = this.parseString(
        this.match(
          extract,
          /"browser_native_hd_url":"(.*?)"/,
          /hd_src\s*:\s*"([^"]*)"/
        )?.[1]
      );

      return {
        url,
        title: this.parseString(title),
        thumbnail,
        duration: durationMs || null,
        fduration: this.toMinute(durationMs),
        externalUrl,
        quality: { sd: sdUrl, hd: hdUrl },
        comments,
      };
    } catch (error) {
      console.error(error);
      return { status: false, data: error.message };
    }
  };

  parseString = (string) => {
    try {
      return JSON.parse(`{"text": "${string}"}`).text;
    } catch {
      return string;
    }
  };

  cleanText = (text) =>
    text
      .replace(/\\u[\dA-Fa-f]{4}/g, (match) =>
        String.fromCharCode(parseInt(match.replace(/\\u/g, ""), 16))
      )
      .replace(/\\+/g, "")
      .replace(/\n/g, " ")
      .trim();

  matchAll = (data, pattern) => {
    const matches = [];
    let match;
    while ((match = pattern.exec(data)) !== null) matches.push(match);
    return matches.length > 0 ? matches : null;
  };

  match = (data, ...patterns) => {
    for (const pattern of patterns) {
      const result = data.match(pattern);
      if (result) return result;
    }
    return null;
  };

  toMinute = (milliseconds) => {
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds < 10 ? "0" : ""}${remainingSeconds}`;
  };
}

/*
  const fb = new Facebook() // export using export default Facebook//use it if you using export default new Facebook()
  const down = await fb.download(url);
  return JSON.stringify(down, null, 2);
  // You can use Cookies using 
  //fb.cookies = "your coookies"
  //or user-agent using
  //fb.ua = ""your user-agent"
  */