/**
 * Buttons helper untuk WhatsApp Baileys original
 *
 * Creator: Jarr
 * Channel: https://whatsapp.com/channel/0029VbBoflt4dTnNWXV4zC09
 *
 * Credits: Nixel
 * Contributors: ~ Ahmad tumbuh kembang
 * Channel: https://whatsapp.com/channel/0029VbCV1ck8fewpdNb2TY2k
 *
 * [ID 🇮🇩] - Jangan hapus creator, credit & contributor hargain!!
 * [ENG 🇬🇧] - Don't delete creator, credit & contributor, appreciate it!!
 *
 * Example code helper? check README.md
 **/

import {
  generateWAMessageFromContent,
  generateWAMessage,
  prepareWAMessageMedia,
  proto
} from '@whiskeysockets/baileys'

// additionalNodes 
const bizNode = {
  tag: 'biz',
  attrs: {},
  content: [{
    tag: 'interactive',
    attrs: { type: 'native_flow', v: '1' },
    content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
  }]
}

export default function makeHelper(sock) {

  //Internal
  const buildMsg = (jid, content, options = {}) =>
    generateWAMessageFromContent(jid, content, {
      userJid: sock.user?.id,
      quoted: options.quoted
    })

  const uploadMedia = async (content) =>
    prepareWAMessageMedia(content, { upload: sock.waUploadToServer })

  const buildHeader = async (content = {}) => {
    if (content.image) {
      const m = await uploadMedia({ image: content.image })
      return { hasMediaAttachment: true, imageMessage: m.imageMessage }
    }
    if (content.video) {
      const m = await uploadMedia({ video: content.video })
      return { hasMediaAttachment: true, videoMessage: m.videoMessage }
    }
    if (content.document) {
      const m = await uploadMedia({
        document: content.document,
        mimetype: content.mimetype || 'application/octet-stream',
        fileName: content.filename || 'file'
      })
      return { hasMediaAttachment: true, documentMessage: m.documentMessage }
    }
    if (content.location) {
      return {
        hasMediaAttachment: true,
        locationMessage: {
          degreesLatitude: content.location.lat || 0,
          degreesLongitude: content.location.lng || 0,
          name: content.location.name || '',
          address: content.location.address || '',
          jpegThumbnail: content.location.jpegThumbnail || Buffer.from([])
        }
      }
    }
    // catalog header — productMessage di dalam header interactiveMessage
    if (content.catalog) {
      const cat = content.catalog
      let productImage
      if (cat.image) {
        const m = await uploadMedia({ image: cat.image })
        productImage = m.imageMessage
      }
      return {
        hasMediaAttachment: true,
        productMessage: {
          product: {
            productImage,
            productId: cat.productId || '',
            title: cat.title || '',
            currencyCode: cat.currency || 'IDR',
            priceAmount1000: (cat.price || 0) * 1000,
            retailerId: cat.retailerId || '',
            url: cat.url || '',
            productImageCount: 1
          },
          businessOwnerJid: cat.businessJid || ''
        }
      }
    }
    return { hasMediaAttachment: false }
  }

  //Button converter 
  const convertButtons = (buttons = []) => buttons.map((btn, i) => {
    if (btn.name) return btn

    const text = btn.displayText || btn.text || ''

    if (btn.url) return {
      name: 'cta_url', 
      buttonParamsJson: JSON.stringify({ 
         display_text: text, 
         url: btn.url 
      }) 
    }
    
    if (btn.copy || btn.copyCode) return { 
      name: 'cta_copy', 
      buttonParamsJson: JSON.stringify({ 
         display_text: text, 
         copy_code: btn.copy || btn.copyCode 
      }) 
    }
    
    if (btn.call || btn.phone) return {
      name: 'cta_call', 
      buttonParamsJson: JSON.stringify({ 
         display_text: text, 
         phone_number: btn.call || btn.phone 
      }) 
    }
    
    if (btn.type === 'reminder' || btn.reminder) return { 
      name: 'cta_reminder', 
      buttonParamsJson: JSON.stringify({ 
        display_text: text 
      }) 
    }
    
    if (btn.type === 'send_location' || btn.type === 'location') return { 
      name: 'send_location', 
      buttonParamsJson: JSON.stringify({}) 
     }
     
    if (btn.type === 'address') return { 
      name: 'address_message', 
      buttonParamsJson: JSON.stringify({ 
        display_text: text 
      }) 
    }
    
    if (btn.transaction_id || btn.type === 'payment_transaction') return { 
      name: 'wa_payment_transaction_details', 
      buttonParamsJson: JSON.stringify({ 
         transaction_id: btn.transaction_id || '' 
      }) 
    }
    
    if (btn.type === 'review_and_pay' || btn.review_and_pay) return { 
      name: 'review_and_pay', 
      buttonParamsJson: JSON.stringify(btn.review_and_pay || btn.params || {}) 
    }
    
    if (btn.product_id || btn.type === 'mpm') return { 
      name: 'mpm', 
      buttonParamsJson: JSON.stringify({ 
        product_id: btn.product_id || '' 
      }) 
    }
    
    if (btn.catalog_product_id || btn.type === 'catalog') return { 
      name: 'automated_greeting_message_view_catalog', 
      buttonParamsJson: JSON.stringify({ 
        business_phone_number: btn.business_phone_number || '', catalog_product_id: btn.catalog_product_id || '' 
      }) 
    }
    
    if (btn.type === 'catalog_message' || btn.thumbnail_product_retailer_id) return { 
      name: 'catalog_message', 
      buttonParamsJson: JSON.stringify({ 
        thumbnail_product_retailer_id: btn.thumbnail_product_retailer_id || btn.retailerId || '' 
      }) 
    }
    
    if (btn.flow_id || btn.galaxy_message || btn.type === 'galaxy') return { 
      name: 'galaxy_message', 
      buttonParamsJson: JSON.stringify({ 
        flow_message_version: btn.flow_message_version || '3', 
        flow_token: btn.flow_token ? JSON.stringify(btn.flow_token) : '{}', 
        flow_id: btn.flow_id || '', 
        flow_cta: btn.flow_cta || 'Open', 
        flow_action: btn.flow_action || 'navigate', 
        flow_action_payload: btn.flow_action_payload || {}, 
        flow_metadata: btn.flow_metadata || {}, 
        icon: btn.icon || 'jarrxz' 
      }) 
    }
    
    if (btn.type === 'booking_confirmation' || btn.booking_confirmation) {
      const p = btn.booking_confirmation || btn.params || {}
      return { name: 'booking_confirmation', buttonParamsJson: JSON.stringify(p) }
    }

    if (btn.sections || btn.rows) {
      const sections = btn.sections
        ? btn.sections.map(sec => ({
            title: sec.title || '',
            highlight_label: sec.highlight_label || undefined,
            rows: (sec.rows || []).map((row, ri) => ({
              header: row.header || undefined,
              title: row.title || row.text || '',
              description: row.description || row.desc || '',
              id: row.id || row.rowId || `row_${ri}`
            }))
          }))
        : [{
            title: btn.sectionTitle || '',
            rows: (btn.rows || []).map((row, ri) => ({
              header: row.header || undefined,
              title: row.title || row.text || '',
              description: row.description || row.desc || '',
              id: row.id || row.rowId || `row_${ri}`
            }))
          }]
      return { name: 'single_select', buttonParamsJson: JSON.stringify({ title: btn.title || btn.buttonText || 'Pilih', sections, icon: btn.icon || 'DEFAULT' }) }
    }

    if (btn.id && !btn.url && !btn.call && !btn.copy) return {
      name: 'quick_reply', 
      buttonParamsJson: JSON.stringify({ 
        display_text: text, 
        id: btn.id 
      }) 
    }

    return { 
      name: 'quick_reply', 
      buttonParamsJson: JSON.stringify({ 
        display_text: text, 
        id: btn.id || `btn_${i}` 
      }) 
    }
  })

  //buildContextInfo quoted + forward
  const buildContextInfo = (options = {}, extra = {}) => {
    const ctx = { ...extra, ...(options.contextInfo || {}) }
    if (options.quoted) {
      const q = options.quoted
      ctx.stanzaId = q?.key?.id
      ctx.participant = q?.key?.participant || q?.key?.remoteJid
      ctx.quotedMessage = q?.message
    }
    if (options.forward || options.forwarded) {
      ctx.forwardingScore = options.forwardingScore || 1
      ctx.isForwarded = true
    }
    return ctx
  }

  const _originalSendMessage = sock.sendMessage.bind(sock)
  const _originalRelayMessage = sock.relayMessage.bind(sock)

  //override relayMessage 
  sock.relayMessage = async (jid, message, options = {}) => {
    if (message && typeof message === 'object' && message.type) {
      return sock.sendMessage(jid, message, options)
    }

    if (message?.imageMessage?.url && !message?.imageMessage?.directPath) {
      try {
        const m = await uploadMedia({ image: message.imageMessage.url })
        message.imageMessage = m.imageMessage
      } catch (_) {}
    }
    const extraNodes = options.additionalNodes || []
    const needsBiz = message?.interactiveMessage || message?.buttonsMessage ||
                     message?.viewOnceMessage?.message?.interactiveMessage
    const hasBiz = extraNodes.some(n => n.tag === 'biz')
    const finalNodes = (needsBiz && !hasBiz) ? [bizNode, ...extraNodes] : extraNodes
    return _originalRelayMessage(jid, message, {
      ...options,
      additionalNodes: finalNodes.length ? finalNodes : undefined
    })
  }

  //override sendMessage
  sock.sendMessage = async (jid, content = {}, options = {}) => {
    // buttons 
    if (content.buttons && Array.isArray(content.buttons)) return sock.sendButtons(jid, content, options)
    if (content.type === 'bottom_sheet')    return sock.sendButtons(jid, content, options)
    if (content.type === 'carousel' || content.carousel) return sock.sendButtons(jid, content, options)
    if (content.type === 'template')        return sock.sendButtons(jid, content, options)
    if (content.type === 'location_buttons') return sock.sendButtons(jid, content, options)
    if (content.type === 'review_and_pay')  return sock.sendButtons(jid, content, options)

    // album
    if (content.type === 'album' || content.album) {
      return sock.sendAlbum(jid, content.medias || content.album || [], options)
    }

    // product
    if (content.type === 'product') return sock.sendProduct(jid, content, options)

    // order
    if (content.type === 'order') return sock.sendOrder(jid, content, options)

    // poll
    if (content.type === 'poll') return sock.sendPoll(jid, content, options)

    // poll snapshot
    if (content.type === 'poll_snapshot') return sock.sendPollSnapshot(jid, content, options)

    // event
    if (content.type === 'event') return sock.sendEvent(jid, content, options)

    // booking confirmation
    if (content.type === 'booking_confirmation') return sock.sendBooking(jid, content, options)

    // link preview
    if (content.type === 'link_preview') return sock.sendLinkPreview(jid, content, options)

    // raw message — content.message adalah proto object-nya
    if (content.type === 'raw') return sock.sendRawMessage(jid, content.message, options)

    if (content === sock.createAIRich) {
      const { quoted, contextInfo, title, footer, addText, addCode, addTable, addSource, addImage, addVideo, addReels, addProduct, addPost, addTip, addSuggest, ...rest } = options
      const builder = sock.createAIRich({ title, footer, contextInfo })
      if (addText)    (Array.isArray(addText)    ? addText    : [addText]).forEach(v => builder.addText(typeof v === 'string' ? v : v[0], v[1]))
      if (addCode)    (Array.isArray(addCode[0]) ? addCode    : [addCode]).forEach(v => builder.addCode(v[0], v[1]))
      if (addTable)   builder.addTable(addTable)
      if (addImage)   builder.addImage(addImage)
      if (addVideo)   builder.addVideo(addVideo)
      if (addReels)   builder.addReels(addReels)
      if (addProduct) builder.addProduct(addProduct)
      if (addPost)    builder.addPost(addPost)
      if (addSource)  builder.addSource(addSource)
      if (addTip)     (Array.isArray(addTip) ? addTip : [addTip]).forEach(v => builder.addTip(v))
      if (addSuggest) builder.addSuggest(addSuggest)
      return sock.sendAIRich(jid, builder, { quoted, ...rest })
    }
    if (content.type === 'ai_rich' || typeof content.send === 'function') return sock.sendAIRich(jid, content, options)
    
    if (content?.rich) {
      const builder = sock.createAIRich()
    
      if (content.rich.footer)
        builder.setFooter(content.rich.footer)
    
      if (content.rich.title)
        builder.setTitle(content.rich.title)
    
      for (const [key, value] of Object.entries(content.rich)) {
        if (['footer', 'title'].includes(key))
          continue
    
        const method = `add${key[0].toUpperCase()}${key.slice(1)}`
    
        if (typeof builder[method] !== 'function')
          continue
    
        if (key === 'code' && Array.isArray(value))
          builder[method](...value)
        else
          builder[method](value)
      }
    
      return sock.sendAIRich(jid, builder, options)
    }
    return _originalSendMessage(jid, content, options)
  }

  //1. sendButtons 
  sock.sendButtons = async (jid, content = {}, options = {}) => {
    const contextInfo = buildContextInfo(options, content.contextInfo || {})

    // raw mode — pakai original sendMessage langsung biar ga infinite loop
    if (content.buttonsMessage || content.templateMessage || content.listMessage || content.productMessage || content.carouselMessage || content.interactiveMessage) {
      return _originalSendMessage(jid, content, options)
    }

    // bottom_sheet
    if (content.type === 'bottom_sheet') {
      const header = await buildHeader(content)
      const buttons = convertButtons(content.buttons || [])
      const msg = buildMsg(jid, {
        viewOnceMessage: {
          message: {
            interactiveMessage: proto.Message.InteractiveMessage.create({
              header: {
                title: content.title || '',
                subtitle: content.subtitle || '',
                hasMediaAttachment: header.hasMediaAttachment || false,
                ...(header.imageMessage    && { imageMessage: header.imageMessage }),
                ...(header.videoMessage    && { videoMessage: header.videoMessage }),
                ...(header.documentMessage && { documentMessage: header.documentMessage })
              },
              body: { text: content.text || '' },
              footer: { text: content.footer || '' },
              contextInfo,
              nativeFlowMessage: {
                buttons,
                messageParamsJson: JSON.stringify({ is_bottom_sheet_mode: true, ...(content.messageParams || {}) })
              }
            })
          }
        }
      }, options)
      return sock.relayMessage(jid, msg.message, {
        messageId: msg.key.id,
        additionalNodes: [bizNode, ...(options.additionalNodes || [])]
      })
    }

    // carousel
    if (content.type === 'carousel' || content.carousel) {
      const cardsData = content.carousel || content.cards || []
      const cards = await Promise.all(cardsData.map(async card => {
        const mediaHeader = await buildHeader(card)
        return {
          header: {
            title: card.title || '',
            hasMediaAttachment: mediaHeader.hasMediaAttachment || false,
            ...(mediaHeader.imageMessage && { imageMessage: mediaHeader.imageMessage }),
            ...(mediaHeader.videoMessage && { videoMessage: mediaHeader.videoMessage })
          },
          body: { text: card.body || card.text || '' },
          footer: { text: card.footer || content.footer || '' },
          nativeFlowMessage: { buttons: convertButtons(card.buttons || []), messageParamsJson: '' }
        }
      }))
      const msg = buildMsg(jid, {
        viewOnceMessage: {
          message: {
            interactiveMessage: proto.Message.InteractiveMessage.create({
              body: { text: content.text || '' },
              footer: { text: content.footer || '' },
              contextInfo,
              carouselMessage: { cards }
            })
          }
        }
      }, options)
      return sock.relayMessage(jid, msg.message, {
        messageId: msg.key.id,
        additionalNodes: [bizNode, ...(options.additionalNodes || [])]
      })
    }

    // template (hydrated)
    if (content.type === 'template') {
      const hydratedButtons = (content.buttons || []).map(btn => {
        if (btn.url)  return { urlButton: { displayText: btn.displayText || btn.text, merchantUrl: btn.url } }
        if (btn.call) return { callButton: { displayText: btn.displayText || btn.text, phoneNumber: btn.call } }
        return { quickReplyButton: { displayText: btn.displayText || btn.text, id: btn.id || btn.text } }
      })
      const msg = buildMsg(jid, {
        templateMessage: {
          hydratedTemplate: {
            hydratedContentText: content.text || '',
            hydratedFooterText: content.footer || '',
            hydratedTitleText: content.title || '',
            hydratedButtons,
            contextInfo
          }
        }
      }, options)
      return sock.relayMessage(jid, msg.message, {
        messageId: msg.key.id,
        additionalNodes: [bizNode, ...(options.additionalNodes || [])]
      })
    }

    // location_buttons
    if (content.type === 'location_buttons') {
      let jpegThumbnail = content.jpegThumbnail || Buffer.from([])
      if (content.thumbnail) {
        if (typeof content.thumbnail === 'string' && content.thumbnail.startsWith('http')) {
          const res = await fetch(content.thumbnail)
          const buff = Buffer.from(await res.arrayBuffer())
          const sharp = (await import('sharp')).default
          jpegThumbnail = await sharp(buff).resize(300, 300, { fit: 'cover' }).jpeg().toBuffer()
        } else if (Buffer.isBuffer(content.thumbnail)) {
          jpegThumbnail = content.thumbnail
        }
      }

      const rawButtons = (content.buttons || []).map((btn, i) => {
        const text = btn.displayText || btn.text || ''
        const base = {
          buttonId: btn.id || btn.buttonId || `btn_${i}`,
          buttonText: { displayText: text },
          type: 1
        }
        // single_select via nativeFlowInfo
        if (btn.sections || btn.rows) {
          const sections = btn.sections
            ? btn.sections.map(sec => ({
                title: sec.title || '',
                highlight_label: sec.highlight_label || '',
                rows: (sec.rows || []).map((row, ri) => ({
                  header: row.header || '',
                  title: row.title || row.text || '',
                  description: row.description || row.desc || '',
                  id: row.id || row.rowId || `row_${ri}`
                }))
              }))
            : [{
                title: btn.sectionTitle || '',
                rows: (btn.rows || []).map((row, ri) => ({
                  header: row.header || '',
                  title: row.title || row.text || '',
                  description: row.description || row.desc || '',
                  id: row.id || row.rowId || `row_${ri}`
                }))
              }]
          base.nativeFlowInfo = {
            name: 'single_select',
            paramsJson: JSON.stringify({ title: btn.title || btn.buttonText || 'Pilih', sections })
          }
        }
        // url
        if (btn.url) base.nativeFlowInfo = { name: 'cta_url', paramsJson: JSON.stringify({ display_text: text, url: btn.url }) }
        // copy
        if (btn.copy || btn.copyCode) base.nativeFlowInfo = { name: 'cta_copy', paramsJson: JSON.stringify({ display_text: text, copy_code: btn.copy || btn.copyCode }) }
        // call
        if (btn.call || btn.phone) base.nativeFlowInfo = { name: 'cta_call', paramsJson: JSON.stringify({ display_text: text, phone_number: btn.call || btn.phone }) }
        return base
      })

      const msg = buildMsg(jid, {
        buttonsMessage: {
          locationMessage: {
            degreesLatitude: content.lat || 0,
            degreesLongitude: content.lng || 0,
            jpegThumbnail
          },
          contentText: content.text || '',
          footerText: content.footer || '',
          buttons: rawButtons,
          headerType: 6,
          contextInfo
        }
      }, options)

      return sock.relayMessage(jid, msg.message, {
        messageId: msg.key.id,
        additionalNodes: [bizNode, ...(options.additionalNodes || [])]
      })
    }

// review_and_pay (payment interactive)
if (content.type === 'review_and_pay') {
  const { generateWAMessageContent } = await import('@whiskeysockets/baileys')
  
  let imageMessage
  if (content.image) {
    const media = await generateWAMessageContent(
      { image: content.image },
      { upload: sock.waUploadToServer }
    )
    imageMessage = media.imageMessage
  }

  const payParams = {
    currency: content.paymentParams?.currency || 'IDR',
    payment_type: '',
    payment_configuration: '',
    transaction_id: '',
    total_amount: content.paymentParams?.total_amount || { value: 0, offset: 100 },
    reference_id: content.paymentParams?.reference_id || `REF-${Date.now()}`,
    order_request_id: content.paymentParams?.order_request_id || crypto.randomUUID(),
    type: content.paymentParams?.type || 'digital-goods',
    payment_method: '',
    payment_status: 'captured',
    payment_timestamp: Math.floor(Date.now() / 1000),
    order: content.paymentParams?.order || {},
    additional_note: content.paymentParams?.additional_note || '',
    native_payment_methods: [JSON.stringify({ name: 'PIX', enabled: false })],
    share_payment_status: true,
    is_soft_deleted: false
  }

  return sock.relayMessage(jid, {
    interactiveMessage: {
      header: {
        title: content.title || '',
        subtitle: content.subtitle || '',
        hasMediaAttachment: !!imageMessage,
        ...(imageMessage && { imageMessage })
      },
      body: { text: content.text || '' },
      footer: { text: content.footer || '' },
      nativeFlowMessage: {
        buttons: [{
          name: 'review_and_pay',
          buttonParamsJson: JSON.stringify(payParams)
        }]
      }
    }
  }, {
    additionalNodes: [
      { tag: 'biz', attrs: { native_flow_name: 'order_details' } },
      ...(options.additionalNodes || [])
    ]
  })
}

    // default interactive
    const header = await buildHeader(content)
    const buttons = convertButtons(content.buttons || [])
    const messageParamsJson = content.messageParams ? JSON.stringify(content.messageParams) : ''
    const msgDef = buildMsg(jid, {
      viewOnceMessage: {
        message: {
          interactiveMessage: proto.Message.InteractiveMessage.create({
            header: {
              title: content.title || '',
              subtitle: content.subtitle || '',
              hasMediaAttachment: header.hasMediaAttachment || false,
              ...(header.imageMessage    && { imageMessage: header.imageMessage }),
              ...(header.videoMessage    && { videoMessage: header.videoMessage }),
              ...(header.documentMessage && { documentMessage: header.documentMessage }),
              ...(header.locationMessage && { locationMessage: header.locationMessage })
            },
            body: { text: content.text || '' },
            footer: { text: content.footer || '' },
            contextInfo,
            nativeFlowMessage: { buttons, messageParamsJson }
          })
        }
      }
    }, options)
    return sock.relayMessage(jid, msgDef.message, {
      messageId: msgDef.key.id,
      additionalNodes: [bizNode, ...(options.additionalNodes || [])]
    })
  }

  //2. sendList 
  sock.sendList = async (jid, content = {}, options = {}) => {
    const contextInfo = buildContextInfo(options, content.contextInfo || {})
    return sock.sendMessage(jid, {
      listMessage: {
        title: content.title || '',
        description: content.text || '',
        buttonText: content.buttonText || 'Pilih',
        footerText: content.footer || '',
        listType: content.listType || 1,
        sections: content.sections || [],
        contextInfo
      }
    }, options)
  }

  //3. sendTemplate 
  sock.sendTemplate = async (jid, content = {}, options = {}) =>
    sock.sendButtons(jid, { ...content, type: 'template' }, options)

  //4. sendLocationButtons
  sock.sendLocationButtons = async (jid, content = {}, options = {}) =>
    sock.sendButtons(jid, { ...content, type: 'location_buttons' }, options)

  //5. sendProduct 
  sock.sendProduct = async (jid, content = {}, options = {}) => {
    const contextInfo = buildContextInfo(options, content.contextInfo || {})
    let productImage
    if (content.image) {
      const m = await uploadMedia({ image: content.image })
      productImage = m.imageMessage
    }

    if (content.buttons && content.buttons.length > 0) {
      const buttons = convertButtons(content.buttons)
      const msgProd = buildMsg(jid, {
        viewOnceMessage: {
          message: {
            interactiveMessage: proto.Message.InteractiveMessage.create({
              header: {
                title: content.title || '',
                hasMediaAttachment: true,
                productMessage: {
                  product: {
                    productImage,
                    productId: content.productId || '',
                    title: content.title || '',
                    description: content.description || '',
                    currencyCode: content.currency || 'IDR',
                    priceAmount1000: (content.price || 0) * 1000,
                    retailerId: content.retailerId || '',
                    url: content.url || '',
                    productImageCount: 1
                  },
                  businessOwnerJid: content.businessJid || sock.user?.id
                }
              },
              body: { text: content.text || content.description || '' },
              footer: { text: content.footer || '' },
              contextInfo,
              nativeFlowMessage: { buttons, messageParamsJson: '' }
            })
          }
        }
      }, options)
      return sock.relayMessage(jid, msgProd.message, {
        messageId: msgProd.key.id,
        additionalNodes: [bizNode, ...(options.additionalNodes || [])]
      })
    }

    const msgProdBare = buildMsg(jid, {
      productMessage: {
        product: {
          productImage,
          productId: content.productId || '',
          title: content.title || '',
          description: content.description || '',
          currencyCode: content.currency || 'IDR',
          priceAmount1000: (content.price || 0) * 1000,
          retailerId: content.retailerId || '',
          url: content.url || '',
          productImageCount: 1
        },
        businessOwnerJid: content.businessJid || sock.user?.id,
        contextInfo
      }
    }, options)
    return sock.relayMessage(jid, msgProdBare.message, {
      messageId: msgProdBare.key.id,
      additionalNodes: [bizNode, ...(options.additionalNodes || [])]
    })
  }

  //6.sendOrder
  sock.sendOrder = async (jid, content = {}, options = {}) => {
    const contextInfo = buildContextInfo(options, content.contextInfo || {})
    return sock.sendMessage(jid, {
      orderMessage: {
        orderId: content.orderId || `ORDER-${Date.now()}`,
        thumbnail: content.thumbnail || '',
        itemCount: content.itemCount || 1,
        status: content.status || 1,
        surface: content.surface || 1,
        message: content.text || '',
        orderTitle: content.title || '',
        sellerJid: content.sellerJid || sock.user?.id,
        token: content.token || 'token',
        totalAmount1000: (content.total || 0) * 1000,
        totalCurrencyCode: content.currency || 'IDR',
        contextInfo
      }
    }, { ...options, additionalNodes: [bizNode, ...(options.additionalNodes || [])] })
  }

  //7. sendPoll 
  sock.sendPoll = async (jid, content = {}, options = {}) => {
    const contextInfo = buildContextInfo(options, content.contextInfo || {})
    return sock.sendMessage(jid, {
      poll: {
        name: content.title || content.name || content.text || '',
        values: content.options || content.values || [],
        selectableCount: content.selectableCount ?? 1
      },
      contextInfo
    }, options)
  }

//8. sendPollSnapshot 
sock.sendPollSnapshot = async (jid, content = {}, options = {}) => {
  const contextInfo = buildContextInfo(options, content.contextInfo || {})

  return sock.relayMessage(jid, {
    messageContextInfo: {
      messageSecret: content.messageSecret || '0tiVDFYxl/DrRad4ll69oDBPirQIC96PT/TSqJEkfQ4='
    },
    pollResultSnapshotMessage: {
      name: content.name || content.title || '',
      pollVotes: (content.pollVotes || []).map(v => ({
        optionName: v.optionName || v.name || '',
        optionVoteCount: String(v.optionVoteCount ?? v.count ?? 0)
      })),
      contextInfo,
      pollType: content.pollType || 'POLL'
    }
  }, {
    ...(options.additionalNodes && { additionalNodes: options.additionalNodes })
  })
}

  //9. sendAlbum 
  sock.sendAlbum = async (jid, medias = [], options = {}) => {
    const album = await generateWAMessage(jid, { text: options.text || '' }, {
      userJid: sock.user?.id,
      quoted: options.quoted
    })
    await sock.relayMessage(jid, album.message, { messageId: album.key.id })
    for (const media of medias) {
      const content = media.image ? { image: media.image, caption: media.caption || '' }
                    : media.video ? { video: media.video, caption: media.caption || '' }
                    : null
      if (!content) continue
      const m = await generateWAMessage(jid, content, {
        userJid: sock.user?.id,
        upload: sock.waUploadToServer
      })
      m.message.messageContextInfo = {
        messageAssociation: {
          associationType: 1,
          parentMessageKey: album.key
        }
      }
      await sock.relayMessage(jid, m.message, { messageId: m.key.id })
    }
    return album
  }

  //10. sendLinkPreview
  sock.sendLinkPreview = async (jid, content = {}, options = {}) => {
    const contextInfo = buildContextInfo(options, content.contextInfo || {})
    let jpegThumbnail = ''
    let thumbnailDirectPath, thumbnailSha256, thumbnailEncSha256, mediaKey, mediaKeyTimestamp
    let thumbnailHeight = content.thumbnailHeight || 1280
    let thumbnailWidth  = content.thumbnailWidth  || 768

    if (content.thumbnail) {
      let buff
      if (Buffer.isBuffer(content.thumbnail)) {
        buff = content.thumbnail
      } else if (typeof content.thumbnail === 'string' && content.thumbnail.startsWith('http')) {
        const res = await fetch(content.thumbnail)
        buff = Buffer.from(await res.arrayBuffer())
      } else {
        buff = Buffer.from(content.thumbnail, 'base64')
      }

      // auto resize dengan sharp
      const sharp = (await import('sharp')).default
      const meta = await sharp(buff).metadata()
      thumbnailHeight = meta.height || thumbnailHeight
      thumbnailWidth  = meta.width  || thumbnailWidth
      const resized = await sharp(buff).resize(200, 200, { fit: 'cover' }).jpeg({ quality: 60 }).toBuffer()
      jpegThumbnail = resized.toString('base64')

      // upload HD thumbnail untuk link preview
      if (content.uploadHD !== false) {
        try {
          const media = await prepareWAMessageMedia(
            { image: buff },
            { upload: sock.waUploadToServer, mediaTypeOverride: 'thumbnail-link' }
          )
          thumbnailDirectPath   = media.imageMessage?.directPath
          thumbnailSha256       = media.imageMessage?.fileSha256
          thumbnailEncSha256    = media.imageMessage?.fileEncSha256
          mediaKey              = media.imageMessage?.mediaKey
          mediaKeyTimestamp     = media.imageMessage?.mediaKeyTimestamp
        } catch (_) {}
      }
    }

    return sock.relayMessage(jid, {
      extendedTextMessage: {
        text: content.text || content.url || '',
        matchedText: content.url || '',
        canonicalUrl: content.url || '',
        title: content.title || '',
        description: content.description || '',
        previewType: content.previewType ?? 0,
        mediaType: content.mediaType ?? 1,
        jpegThumbnail,
        ...(thumbnailDirectPath && { thumbnailDirectPath }),
        ...(thumbnailSha256     && { thumbnailSha256 }),
        ...(thumbnailEncSha256  && { thumbnailEncSha256 }),
        ...(mediaKey            && { mediaKey }),
        ...(mediaKeyTimestamp   && { mediaKeyTimestamp }),
        thumbnailHeight,
        thumbnailWidth,
        inviteLinkGroupTypeV2: content.inviteLinkGroupTypeV2 || 'DEFAULT',
        contextInfo
      }
    }, {})
  }

  //11. sendEvent
  sock.sendEvent = async (jid, content = {}, options = {}) => {
    const startTime = content.startTime
      ? Math.floor(new Date(content.startTime).getTime() / 1000)
      : Math.floor(Date.now() / 1000)

    return sock.relayMessage(jid, {
      messageContextInfo: {
        messageSecret: content.messageSecret || 'ptz3I2WYmmosIUCYwP7vaPyNLHhZtbEyFA64NyaU3Ok=',
        limitSharingV2: {
          sharingLimited: false,
          trigger: 'CHAT_SETTING',
          limitSharingSettingTimestamp: String(Date.now()),
          initiatedByMe: false
        }
      },
      eventMessage: {
        isCanceled: false,
        name: content.name || content.title || '',
        startTime: String(startTime),
        extraGuestsAllowed: content.extraGuestsAllowed ?? false,
        isScheduleCall: content.isScheduleCall ?? false,
        hasReminder: content.hasReminder ?? true,
        reminderOffsetSec: String(content.reminderOffsetSec || 3600)
      }
    }, {
      additionalNodes: [
        { tag: 'meta', attrs: { event_type: 'creation' } },
        ...(options.additionalNodes || [])
      ]
    })
  }

  //12. createEvent (builder pattern) 
  sock.createEvent = (options = {}) => {
    const builder = {
      _title: options.title || '',
      _startTime: options.startTime || null,
      _hasReminder: options.hasReminder ?? true,
      _reminderOffsetSec: options.reminderOffsetSec || 3600,
      _extraGuestsAllowed: options.extraGuestsAllowed ?? false,
      _isScheduleCall: options.isScheduleCall ?? false,
      _messageSecret: options.messageSecret || 'ptz3I2WYmmosIUCYwP7vaPyNLHhZtbEyFA64NyaU3Ok=',
      _buttons: [],
      _footer: options.footer || '',
      _quoted: options.quoted || null,

      setTitle(title) { this._title = title; return this },
      setStartTime(t) { this._startTime = t; return this },
      setReminder(sec) { this._reminderOffsetSec = sec; return this },
      setFooter(footer) { this._footer = footer; return this },
      setQuoted(q) { this._quoted = q; return this },

      addButton(name, params = {}) {
        this._buttons.push({ name, buttonParamsJson: JSON.stringify(params) })
        return this
      },

      async send(jid, opts = {}) {
        const startTime = this._startTime
          ? Math.floor(new Date(this._startTime).getTime() / 1000)
          : Math.floor(Date.now() / 1000)

        const quoted = this._quoted || opts.quoted

        // jika ada buttons → pakai interactiveMessage + eventMessage via header
        if (this._buttons.length > 0) {
          const contextInfo = buildContextInfo({ quoted, ...(opts.contextInfo || {}) })
          const msgEv = buildMsg(jid, {
            viewOnceMessage: {
              message: {
                interactiveMessage: proto.Message.InteractiveMessage.create({
                  header: { title: this._title, hasMediaAttachment: false },
                  body: { text: '' },
                  footer: { text: this._footer },
                  contextInfo,
                  nativeFlowMessage: { buttons: this._buttons, messageParamsJson: '' }
                })
              }
            }
          }, { quoted })
          return sock.relayMessage(jid, msgEv.message, {
            messageId: msgEv.key.id,
            additionalNodes: [
              bizNode,
              { tag: 'meta', attrs: { event_type: 'creation' } },
              ...(opts.additionalNodes || [])
            ]
          })
        }

        // tanpa buttons → eventMessage biasa
        return sock.relayMessage(jid, {
          messageContextInfo: {
            messageSecret: this._messageSecret,
            limitSharingV2: {
              sharingLimited: false,
              trigger: 'CHAT_SETTING',
              limitSharingSettingTimestamp: String(Date.now()),
              initiatedByMe: false
            }
          },
          eventMessage: {
            isCanceled: false,
            name: this._title,
            startTime: String(startTime),
            extraGuestsAllowed: this._extraGuestsAllowed,
            isScheduleCall: this._isScheduleCall,
            hasReminder: this._hasReminder,
            reminderOffsetSec: String(this._reminderOffsetSec)
          }
        }, {
          additionalNodes: [
            { tag: 'meta', attrs: { event_type: 'creation' } },
            ...(opts.additionalNodes || [])
          ]
        })
      }
    }
    return builder
  }

  //13. sendBooking 
  sock.sendBooking = async (jid, content = {}, options = {}) => {
    const contextInfo = buildContextInfo(options, content.contextInfo || {})
    const params = {
      start_datetime: content.start_datetime || '',
      end_datetime: content.end_datetime || '',
      location: content.location || '',
      booking_url: content.booking_url || '',
      phone_number: content.phone_number || '',
      booking_management_url: content.booking_management_url || '',
      description: content.description || '',
      email: content.email || '',
      display_text: content.display_text || 'Book Now',
      display_content: content.display_content || {}
    }
    const msg = buildMsg(jid, {
      interactiveMessage: proto.Message.InteractiveMessage.create({
        header: { title: content.title || '', hasMediaAttachment: false },
        body: { text: content.text || '' },
        footer: { text: content.footer || '' },
        contextInfo,
        nativeFlowMessage: {
          buttons: [{ name: 'booking_confirmation', buttonParamsJson: JSON.stringify(params) }],
          messageParamsJson: ''
        }
      })
    }, options)
    return sock.relayMessage(jid, msg.message, {
      messageId: msg.key.id,
      additionalNodes: [bizNode, ...(options.additionalNodes || [])]
    })
  }

  //14. sendRawMessage 
  sock.sendRawMessage = async (jid, message, options = {}) => {
    const contextInfo = buildContextInfo(options)
    const keys = Object.keys(message)
    if (keys.length && (options.quoted || options.forward)) {
      const firstKey = keys[0]
      if (message[firstKey] && typeof message[firstKey] === 'object') {
        message[firstKey].contextInfo = {
          ...(message[firstKey].contextInfo || {}),
          ...contextInfo
        }
      }
    }
    const msg = buildMsg(jid, message, options)
    const extraNodes = options.additionalNodes || []
    const needsBiz = message?.interactiveMessage || message?.buttonsMessage ||
                     message?.viewOnceMessage?.message?.interactiveMessage
    const hasBiz = extraNodes.some(n => n.tag === 'biz')
    const finalNodes = (needsBiz && !hasBiz) ? [bizNode, ...extraNodes] : extraNodes

    return sock.relayMessage(jid, msg.message, {
      messageId: msg.key.id,
      additionalNodes: finalNodes.length ? finalNodes : undefined
    })
  }

  //15. sendAIRich 
  const extractIE = (text, { extract = true, hyperlink = true, citation = true, latex = true } = {}) => {
    if (!extract) return { text, ie: [] }
    let ie = [], result = '', last = 0, citation_index = 1, hyperlink_index = 0, latex_index = 0, stack = []
    for (let i = 0; i < text.length; i++) {
      if (text[i] == '[' && text[i - 1] != '\\') {
        stack.push(i)
      } else if (text[i] == ']' && (text[i + 1] == '(' || text[i + 1] == '<')) {
        let start = stack.pop()
        if (start == null) continue
        let open = text[i + 1], close = open == '(' ? ')' : '>', type = open == '(' ? 'link' : 'latex', end = i + 2, depth = 1
        while (end < text.length && depth) {
          if (text[end] == open && text[end - 1] != '\\') depth++
          else if (text[end] == close && text[end - 1] != '\\') depth--
          end++
        }
        if (depth) continue
        let raw = text.slice(start + 1, i).trim(), url = text.slice(i + 2, end - 1).trim(), key, tag, data
        if (type == 'latex') {
          if (!latex) continue
          let [txt = '', width = null, height = null, font_height = null, padding = null] = raw.split('|')
          key = `NIXEL_LATEX_${latex_index++}`
          tag = `{{${key}}}${txt || 'image'}{{/${key}}}`
          data = { type: 'latex', ie: { key, text: txt, url, width, height, font_height, padding } }
        } else if (raw) {
          if (!hyperlink) continue
          key = `NIXEL_HYPERLINK_${hyperlink_index++}`
          tag = `{{${key}}}${url}{{/${key}}}`
          data = { type: 'hyperlink', ie: { key, text: raw, url } }
        } else {
          if (!citation) continue
          key = `NIXEL_CITATION_${citation_index - 1}`
          tag = `{{${key}}}${url}{{/${key}}}`
          data = { type: 'citation', ie: { reference_id: citation_index++, key, text: '', url } }
        }
        result += text.slice(last, start) + tag
        last = end
        ie.push(data)
        i = end - 1
      }
    }
    result += text.slice(last)
    return { text: result, ie }
  }

  const newLayout = (name, data) => ({
    view_model: {
      [Array.isArray(data) ? 'primitives' : 'primitive']: data,
      __typename: `GenAI${name}LayoutViewModel`
    }
  })

  const aiRichTokenizer = (code, lang = 'javascript') => {
    const keywordsMap = {
      javascript: new Set(['break','case','catch','continue','debugger','delete','do','else','finally','for','function','if','in','instanceof','new','return','switch','this','throw','try','typeof','var','void','while','with','true','false','null','undefined','class','const','let','super','extends','export','import','yield','static','constructor','async','await','get','set'])
    }
    const TYPE_MAP = { 0: 'DEFAULT', 1: 'KEYWORD', 2: 'METHOD', 3: 'STR', 4: 'NUMBER', 5: 'COMMENT' }
    const keywords = keywordsMap[lang] || new Set()
    const tokens = []
    let i = 0
    const push = (content, type) => {
      if (!content) return
      const last = tokens[tokens.length - 1]
      if (last && last.highlightType === type) last.codeContent += content
      else tokens.push({ codeContent: content, highlightType: type })
    }
    while (i < code.length) {
      const c = code[i]
      if (/\s/.test(c)) { let s = i; while (i < code.length && /\s/.test(code[i])) i++; push(code.slice(s, i), 0); continue }
      if (c === '/' && code[i + 1] === '/') { let s = i; i += 2; while (i < code.length && code[i] !== '\n') i++; push(code.slice(s, i), 5); continue }
      if (c === '"' || c === "'" || c === '`') {
        let s = i, q = c; i++
        while (i < code.length) {
          if (code[i] === '\\' && i + 1 < code.length) i += 2
          else if (code[i] === q) { i++; break }
          else i++
        }
        push(code.slice(s, i), 3); continue
      }
      if (/[0-9]/.test(c)) { let s = i; while (i < code.length && /[0-9.]/.test(code[i])) i++; push(code.slice(s, i), 4); continue }
      if (/[a-zA-Z_$]/.test(c)) {
        let s = i
        while (i < code.length && /[a-zA-Z0-9_$]/.test(code[i])) i++
        const word = code.slice(s, i)
        let type = 0
        if (keywords.has(word)) type = 1
        else { let j = i; while (j < code.length && /\s/.test(code[j])) j++; if (code[j] === '(') type = 2 }
        push(word, type); continue
      }
      push(c, 0); i++
    }
    return {
      codeBlock: tokens,
      unified_codeBlock: tokens.map(t => ({ content: t.codeContent, type: TYPE_MAP[t.highlightType] }))
    }
  }

  const toTableMetadata = (arr) => {
    if (!Array.isArray(arr) || !arr.every(row => Array.isArray(row) && row.every(cell => typeof cell === 'string'))) {
      throw new TypeError('Table must be a nested array of strings')
    }
    const [header, ...rows] = arr
    const maxLen = Math.max(header.length, ...rows.map(r => r.length))
    const normalize = r => [...r, ...Array(maxLen - r.length).fill('')]
    const unified_rows = [
      { is_header: true, cells: normalize(header) },
      ...rows.map(r => ({ is_header: false, cells: normalize(r) }))
    ]
    const rowsMeta = unified_rows.map(r => ({ items: r.cells, ...(r.is_header ? { isHeading: true } : {}) }))
    return { title: '', rows: rowsMeta, unified_rows }
  }

  sock.sendAIRich = async (jid, builder = {}, options = {}) => {
    const {
      _title: title = '',
      _footer: footer = '',
      _contextInfo: contextInfo = {},
      _extraPayload: extraPayload = {},
      _richResponseSources: richResponseSources = [],
      forwarded = true
    } = builder
    
    const submessages = builder._submessages || []
    const sections = [...(builder._sections || [])]
    const allSections = sections

    const forward = forwarded ? {
      forwardingScore: 1,
      isForwarded: true,
      forwardedAiBotMessageInfo: { botJid: '0@bot' },
      forwardOrigin: 4
    } : {}

    const quoted = options.quoted
    const qObj = quoted ? {
      stanzaId: quoted?.key?.id,
      participant: quoted?.key?.participant || quoted?.key?.remoteJid,
      quotedType: 0,
      quotedMessage: quoted?.message
    } : {}

    const payload = {
      messageContextInfo: {
        deviceListMetadata: {},
        deviceListMetadataVersion: 2,
        botMetadata: {
          messageDisclaimerText: footer || title,
          richResponseSourcesMetadata: { sources: richResponseSources }
        }
      },
      ...extraPayload,
      botForwardedMessage: {
        message: {
          richResponseMessage: {
            messageType: 1,
            submessages,
            unifiedResponse: {
              data: Buffer.from(JSON.stringify({
                response_id: crypto.randomUUID(),
                sections: allSections
              })).toString('base64')
            },
            contextInfo: { ...forward, ...qObj, ...contextInfo }
          }
        }
      }
    }

    const msg = generateWAMessageFromContent(jid, payload, {
      userJid: sock.user?.id,
      quoted: options.quoted
    })

    return sock.relayMessage(jid, msg.message, { messageId: msg.key.id, ...options })
  }

  //16. createAIRich (builder pattern) 
  sock.createAIRich = (options = {}) => {
    const builder = {
      _title: options.title || '',
      _footer: options.footer || '',
      _contextInfo: options.contextInfo || {},
      _extraPayload: options.extraPayload || {},
      _submessages: [],
      _sections: [],
      _richResponseSources: [],

      setTitle(title) { this._title = title; return this },
      setFooter(footer) { this._footer = footer; return this },
      setContextInfo(obj) { this._contextInfo = obj; return this },
      addPayload(obj) { Object.assign(this._extraPayload, obj); return this },

      addText(text, { hyperlink = true, citation = true, latex = true } = {}) {
        const extractedIE = extractIE(text, { hyperlink, citation, latex })
        const inline_entities = extractedIE.ie.map(({ type, ie }) => {
          if (type == 'hyperlink') return { key: ie.key, metadata: { display_name: ie.text, is_trusted: true, url: ie.url, __typename: 'GenAIInlineLinkItem' } }
          if (type == 'citation')  return { key: ie.key, metadata: { reference_id: ie.reference_id, reference_url: ie.url, reference_title: ie.url, reference_display_name: ie.url, sources: [], __typename: 'GenAISearchCitationItem' } }
          if (type == 'latex')     return { key: ie.key, metadata: { latex_expression: ie.text, latex_image: { url: ie.url, width: Number(ie.width) || 100, height: Number(ie.height) || 100 }, font_height: Number(ie.font_height) || 83.333333333333, padding: Number(ie.padding) || 15, __typename: 'GenAILatexItem' } }
        })
        this._sections.push(newLayout('Single', { text: extractedIE.text, ...(inline_entities.length && { inline_entities }), __typename: 'GenAIMarkdownTextUXPrimitive' }))
        return this
      },

      addCode(language, code) {
        const meta = aiRichTokenizer(code, language)
        this._submessages.push({ messageType: 5, codeMetadata: { codeLanguage: language, codeBlocks: meta.codeBlock } })
        this._sections.push(newLayout('Single', { language, code_blocks: meta.unified_codeBlock, __typename: 'GenAICodeUXPrimitive' }))
        return this
      },

      addTable(table) {
        const meta = toTableMetadata(table)
        this._submessages.push({ messageType: 4, tableMetadata: { title: meta.title, rows: meta.rows } })
        this._sections.push(newLayout('Single', { rows: meta.unified_rows, __typename: 'GenATableUXPrimitive' }))
        return this
      },

      addSource(sources = []) {
        if (sources.every(item => typeof item === 'string')) sources = [sources]
        const source = sources.map(([profile_url, url, text]) => ({
          source_type: 'THIRD_PARTY',
          source_display_name: text ?? '',
          source_subtitle: 'AI',
          source_url: url ?? '',
          favicon: { url: profile_url ?? '', mime_type: 'image/jpeg', width: 16, height: 16 }
        }))
        this._sections.push(newLayout('Single', { sources: source, __typename: 'GenAISearchResultPrimitive' }))
        return this
      },

      addImage(imageUrl) {
        const imageUrls = (Array.isArray(imageUrl) ? imageUrl : [imageUrl]).map(url => ({
          imagePreviewUrl: url, imageHighResUrl: url, sourceUrl: 'https://t.me/xstoretelebot/'
        }))
        this._submessages.push({ messageType: 1, gridImageMetadata: { gridImageUrl: { imagePreviewUrl: Array.isArray(imageUrl) ? imageUrl[0] : imageUrl }, imageUrls } })
        imageUrls.forEach(({ imagePreviewUrl }) => {
          this._sections.push(newLayout('Single', { media: { url: imagePreviewUrl, mime_type: 'image/png' }, imagine_type: 'IMAGE', status: { status: 'READY' }, __typename: 'GenAIImaginePrimitive' }))
        })
        return this
      },

      addVideo(videoUrl) {
        const videoUrls = (Array.isArray(videoUrl) ? videoUrl : [videoUrl]).map(item => {
          const [url, duration = 0] = item.split('|')
          return { videoPreviewUrl: url, videoHighResUrl: url, duration: Number(duration) || 0, sourceUrl: 'https://t.me/xstoretelebot/' }
        })
        this._submessages.push({ messageType: 2, messageText: '[ CANNOT_LOAD_VIDEO ]' })
        videoUrls.forEach(({ videoPreviewUrl, duration }) => {
          this._sections.push(newLayout('Single', { media: { url: videoPreviewUrl, mime_type: 'video/mp4', duration }, imagine_type: 'ANIMATE', status: { status: 'READY' }, __typename: 'GenAIImaginePrimitive' }))
        })
        return this
      },

      addReels(reelsItems = []) {
        if (!Array.isArray(reelsItems)) reelsItems = [reelsItems]
        this._submessages.push({ messageType: 9, contentItemsMetadata: { contentType: 1, itemsMetadata: reelsItems.map(item => ({ reelItem: { title: item.username ?? '', profileIconUrl: item.profileIconUrl ?? item.profile_url ?? '', thumbnailUrl: item.thumbnailUrl ?? item.thumbnail ?? '', videoUrl: item.videoUrl ?? item.url ?? '' } })) } })
        reelsItems.forEach((item, idx) => {
          this._richResponseSources.push({ provider: 'NIXEL', thumbnailCDNURL: item.thumbnailUrl ?? item.thumbnail ?? '', sourceProviderURL: item.videoUrl ?? item.url ?? '', sourceQuery: '', faviconCDNURL: item.profileIconUrl ?? item.profile_url ?? '', citationNumber: idx + 1, sourceTitle: item.username ?? '' })
        })
        this._sections.push(newLayout('HScroll', reelsItems.map(item => ({ reels_url: item.videoUrl ?? item.url ?? '', thumbnail_url: item.thumbnailUrl ?? item.thumbnail ?? '', creator: item.username ?? item.title ?? '', avatar_url: item.profileIconUrl ?? item.profile_url ?? '', reels_title: item.reels_title ?? item.title ?? '', likes_count: item.likes_count ?? item.like ?? 0, shares_count: item.shares_count ?? item.share ?? 0, view_count: item.view_count ?? item.view ?? 0, reel_source: item.reel_source ?? item.source ?? 'IG', is_verified: !!(item.is_verified || item.verified), __typename: 'GenAIReelPrimitive' }))))
        return this
      },

      addProduct(data = {}) {
        const items = Array.isArray(data) ? data : [data]
        this._submessages.push({ messageType: 2, messageText: '[ CANNOT_LOAD_PRODUCT ]' })
        const product = items.map(item => ({ title: item.title, brand: item.brand, price: item.price, sale_price: item.sale_price, product_url: item.product_url ?? item.url, image: { url: item.image_url ?? item.image }, additional_images: [{ url: item.icon_url ?? item.icon }], __typename: 'GenAIProductItemCardPrimitive' }))
        this._sections.push(newLayout(Array.isArray(data) ? 'HScroll' : 'Single', Array.isArray(data) ? product : product[0]))
        return this
      },

      addPost(data = {}) {
        const posts = Array.isArray(data) ? data : [data]
        this._submessages.push({ messageType: 2, messageText: '[ CANNOT_LOAD_POST ]' })
        const primitives = posts.map(p => ({ title: p.title ?? '', subtitle: p.subtitle ?? '', username: p.username ?? '', profile_picture_url: p.profile_picture_url ?? p.profile_url ?? '', is_verified: !!(p.is_verified || p.verified), thumbnail_url: p.thumbnail_url ?? p.thumbnail ?? '', post_caption: p.post_caption ?? p.caption ?? '', likes_count: p.likes_count ?? p.like ?? 0, comments_count: p.comments_count ?? p.comment ?? 0, shares_count: p.shares_count ?? p.share ?? 0, post_url: p.post_url ?? p.url ?? '', post_deeplink: p.post_deeplink ?? p.deeplink ?? '', source_app: p.source_app || p.source || 'INSTAGRAM', footer_label: p.footer_label ?? p.footer ?? '', footer_icon: p.footer_icon ?? p.icon ?? '', is_carousel: posts.length > 1, orientation: p.orientation ?? 'LANDSCAPE', post_type: p.post_type ?? 'VIDEO', __typename: 'GenAIPostPrimitive' }))
        this._sections.push(newLayout('HScroll', primitives))
        return this
      },

      addTip(text) {
        this._sections.push(newLayout('Single', { text, __typename: 'GenAIMetadataTextPrimitive' }))
        return this
      },

      addSuggest(suggestion) {
        const suggest = (Array.isArray(suggestion) ? suggestion : [suggestion]).map(text => ({ prompt_text: text, prompt_type: 'SUGGESTED_PROMPT', __typename: 'GenAIFollowUpSuggestionPillPrimitive' }))
        this._sections.push(newLayout('ActionRow', suggest))
        return this
      },

      async send(jid, opts = {}) {
        return sock.sendAIRich(jid, this, opts)
      }
    }
    return builder
  }

  return sock
}
