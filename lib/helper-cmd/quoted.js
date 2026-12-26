/*

  WhatsApp bot base || jxz based 
  WhatsApp bot dengan library Baileys & runtime di NodeJs
  
  * Creator : @jarroffc2
  * Follow : https://whatsapp.com/channel/0029VbBoflt4dTnNWXV4zC09

 Jangan lupa baca README.md & EXAMPLE.js yaa

*/

import "../../settings.js";

global.qpix = {
  key: {
    fromMe: false,
    participant: "13135550002@s.whatsapp.net",
    remoteJid: "13135550002@s.whatsapp.net",
  },
  message: {
    interactiveMessage: {
      body: { text: "Payment Info" },
      nativeFlowMessage: {
        buttons: [
          {
            name: "payment_info",
            buttonParamsJson: JSON.stringify({
              currency: "IDR",
              total_amount: { value: 999999999999999, offset: 0 },
              reference_id: "jarr",
              type: "physical-goods",
              order: {
                status: "pending",
                subtotal: { value: 999999999999999, offset: 0 },
                order_type: "ORDER",
                items: [
                  {
                    name: "jarr",
                    amount: { value: 999999999999999, offset: 0 },
                    quantity: 1,
                    sale_amount: { value: 999999999999999, offset: 0 },
                  },
                ],
              },
              payment_settings: [
                {
                  type: "pix_static_code",
                  pix_static_code: {
                    merchant_name: "jarr",
                    key: "jarrxz",
                    key_type: "EVP",
                  },
                },
              ],
              share_payment_status: false,
            }),
          },
        ],
      },
    },
  },
}

global.qch = {
    key: {
        fromMe: false,
        participant: "0@s.whatsapp.net",
        remoteJid: "0@s.whatsapp.net"
    },
    message: {
        newsletterAdminInviteMessage: {
            newsletterJid: "120363420360528990@newsletter",
            newsletterName: "jarrxz",
            caption: `j for ${global.namaOwner}`,
            inviteExpiration: "1757494779"
        }
    }
};

global.qkontak = {
     key: {
       participant: `${(global.owner?.[0] || '0').replace(/[^0-9]/g, '')}@s.whatsapp.net`,
       remoteJid: `${(global.owner?.[0] || '0').replace(/[^0-9]/g, '')}@s.whatsapp.net`
    },
  message: {
   'contactMessage': {
   'displayName': `© support ${global.namaOwner}`,
   'vcard': `BEGIN:VCARD
   VERSION:3.0
   N:XL;ttname,;;;
   FN:ttname
   item1.TEL;waid=15517868409:+1 551 786-8409
   item1.X-ABLabel:Ponsel
   END:VCARD`,
    sendEphemeral: true
    }
  }
}

global.qpoll = (jid) => ({
      key: { 
        fromMe: false, 
        participant: "0@s.whatsapp.net",
        remoteJid: jid
      }, 
      message: { 
        "pollCreationMessageV3": { 
          "name": `© powered ${global.namaBot}`, 
          "options": [ 
            { 
              "optionName": "1" 
            }, 
            { 
              "optionName": "2" 
            }
          ],  
           "selectableOptionsCount": 1 
        }
      }
    });

global.qloc = (jid) => ({
  key: {
    participant: '0@s.whatsapp.net',
    remoteJid: jid
  },
  message: {
    locationMessage: {
      name: `j for ${global.namaOwner}`, 
    }
  }
})