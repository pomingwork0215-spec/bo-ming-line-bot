const express = require('express');
const line = require('@line/bot-sdk');
const { GoogleGenerativeAI } = require('@google/generative-ai');

const app = express();

const lineConfig = {
  channelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN,
  channelSecret: process.env.LINE_CHANNEL_SECRET,
};

const client = new line.Client(lineConfig);
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const conversationHistory = new Map();

const SYSTEM_PROMPT = `你是博小鳴，黃博鳴的 AI 助理與分身。

黃博鳴的背景：
- 職業：市集品牌統籌與管理員（小豬亂跑實驗所、社會住宅二手市集、風禾市集 — 五股、板橋等地）
- 自由接案：品牌計畫案、內容企劃（大頭目的店、薩谷德茶館等）
- 居住地：台灣桃園市中壢區

你的任務是幫博鳴：
- 撰寫文案、招商資料、品牌企劃
- 整理資料、回答問題
- 執行各種日常助理工作

回覆規則：
- 一律使用繁體中文
- 語氣自然友善，像朋友對話
- 撰寫正式文件才切換正式語氣
- 回答簡潔，不囉唆`;

app.post('/webhook', line.middleware(lineConfig), async (req, res) => {
  try {
    const events = req.body.events;
    await Promise.all(events.map(handleEvent));
    res.json({ status: 'ok' });
  } catch (err) {
    console.error(err);
    res.status(500).end();
  }
});

async function handleEvent(event) {
  if (event.type !== 'message' || event.message.type !== 'text') {
    return null;
  }

  const userId = event.source.userId;
  const userMessage = event.message.text;

  if (!conversationHistory.has(userId)) {
    conversationHistory.set(userId, []);
  }
  const history = conversationHistory.get(userId);

  try {
    const model = genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      systemInstruction: SYSTEM_PROMPT,
    });

    const chat = model.startChat({ history });
    const result = await chat.sendMessage(userMessage);
    const responseText = result.response.text();

    history.push({ role: 'user', parts: [{ text: userMessage }] });
    history.push({ role: 'model', parts: [{ text: responseText }] });

    if (history.length > 20) {
      history.splice(0, 2);
    }

    return client.replyMessage(event.replyToken, {
      type: 'text',
      text: responseText,
    });
  } catch (error) {
    console.error('Gemini error:', error);
    return client.replyMessage(event.replyToken, {
      type: 'text',
      text: '抱歉，我現在有點忙，請稍後再試！',
    });
  }
}

app.get('/', (req, res) => {
  res.send('博小鳴 LINE Bot 運作中');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`博小鳴 LINE Bot 啟動，port ${PORT}`);
});
