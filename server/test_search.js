require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

async function test() {
  let url = `https://generativelanguage.googleapis.com/v1beta/models?key=${process.env.GEMINI_API_KEY}`;
  let allModels = [];
  try {
    while (url) {
      const response = await fetch(url);
      const data = await response.json();
      allModels.push(...data.models.map(m => m.name));
      url = data.nextPageToken ? `https://generativelanguage.googleapis.com/v1beta/models?key=${process.env.GEMINI_API_KEY}&pageToken=${data.nextPageToken}` : null;
    }
    console.log(allModels.filter(n => n.includes('flash') || n.includes('pro')));
  } catch (err) {
    console.error("FAILED:", err.message);
  }
}
test();
