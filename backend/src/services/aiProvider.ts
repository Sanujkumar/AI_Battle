import { GoogleGenerativeAI } from "@google/generative-ai";

interface AIProvider {
  generate(prompt: string, challenge: string): Promise<string>;
}

class GeminiProvider implements AIProvider {
  private client: GoogleGenerativeAI;

  // ✅ FINAL WORKING MODEL
  private model: string = "gemini-1.5-flash";

  constructor(apiKey: string) {
    console.log("🔑 Gemini API Key:", apiKey ? "FOUND ✅" : "MISSING ❌");
    this.client = new GoogleGenerativeAI(apiKey);
  }

  async generate(prompt: string, challenge: string): Promise<string> {
    try {
      console.log("🚀 Gemini generate called");
      console.log("🧠 Model:", this.model);

      const model = this.client.getGenerativeModel({
        model: this.model,
      });

      const fullPrompt = `Challenge: ${challenge}\nPrompt: ${prompt}`;

      console.log("📤 Sending to Gemini...");

      const result = await model.generateContent(fullPrompt);

      const response = await result.response;
      const text = response.text();

      console.log("✅ Gemini response received");
      console.log("📥 Output:", text);

      return text;
    } catch (err: any) {
      console.error("❌ Gemini ERROR:", err.message);
      throw err;
    }
  }
}

class MockProvider implements AIProvider {
  async generate(prompt: string, challenge: string): Promise<string> {
    console.log("⚠️ Using MOCK provider");

    await new Promise((resolve) =>
      setTimeout(resolve, 2000)
    );

    return `[Mock AI Output]

Challenge: ${challenge}
Prompt: "${prompt}"`;
  }
}

function createAIProvider(): AIProvider {
  const apiKey = process.env.GEMINI_API_KEY;

  console.log("🔍 Checking API key...");

  if (apiKey && apiKey !== "your_gemini_api_key_here") {
    console.log("✅ Using Gemini Provider");
    return new GeminiProvider(apiKey);
  }

  console.log("❌ No API key → Using MOCK");
  return new MockProvider();
}

export const aiProvider = createAIProvider();  