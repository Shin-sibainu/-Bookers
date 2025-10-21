import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { prompt } = await request.json();

    if (!prompt) {
      return NextResponse.json(
        { error: 'プロンプトが必要です' },
        { status: 400 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.error('GEMINI_API_KEY is not configured');
      return NextResponse.json(
        { error: 'API設定エラー。管理者にお問い合わせください。' },
        { status: 500 }
      );
    }

    // Gemini API (Imagen 3) endpoint for image generation
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-001:predict?key=${apiKey}`;

    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        instances: [
          {
            prompt: `Create a professional logo: ${prompt}. High quality, clean design, suitable for web use.`,
          },
        ],
        parameters: {
          sampleCount: 1,
          aspectRatio: '1:1',
          personGeneration: 'dont_allow',
          safetyFilterLevel: 'block_some',
          negativePrompt: 'blurry, low quality, distorted, amateur',
        },
      }),
    });

    if (!response.ok) {
      const errorData = await response.text();
      console.error('Gemini API error:', errorData);

      // Try alternative endpoint for Gemini 2.5 Flash with imagen
      const altApiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview:generateContent?key=${apiKey}`;

      const altResponse = await fetch(altApiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Create a professional logo: ${prompt}. High quality, clean design, suitable for web use. Return the image in base64 format.`,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 1.0,
            maxOutputTokens: 8192,
          },
        }),
      });

      if (!altResponse.ok) {
        const altErrorData = await altResponse.text();
        console.error('Alternative API error:', altErrorData);
        return NextResponse.json(
          { error: 'ロゴの生成に失敗しました。もう一度お試しください。' },
          { status: 500 }
        );
      }

      const altData = await altResponse.json();

      // Extract image from response
      if (altData.candidates && altData.candidates[0]) {
        const content = altData.candidates[0].content;
        if (content && content.parts && content.parts[0]) {
          // If the response contains inline data (base64 image)
          if (content.parts[0].inlineData) {
            const imageData = content.parts[0].inlineData.data;
            const mimeType = content.parts[0].inlineData.mimeType || 'image/png';
            const imageUrl = `data:${mimeType};base64,${imageData}`;
            return NextResponse.json({ imageUrl });
          }
        }
      }

      return NextResponse.json(
        { error: 'ロゴの生成に失敗しました。' },
        { status: 500 }
      );
    }

    const data = await response.json();

    // Extract the generated image
    if (data.predictions && data.predictions[0]) {
      const prediction = data.predictions[0];

      // The image might be in different formats depending on the API response
      let imageUrl = '';

      if (prediction.bytesBase64Encoded) {
        imageUrl = `data:image/png;base64,${prediction.bytesBase64Encoded}`;
      } else if (prediction.mimeType && prediction.bytesBase64Encoded) {
        imageUrl = `data:${prediction.mimeType};base64,${prediction.bytesBase64Encoded}`;
      } else if (prediction.image) {
        imageUrl = prediction.image;
      }

      if (imageUrl) {
        return NextResponse.json({ imageUrl });
      }
    }

    return NextResponse.json(
      { error: 'ロゴの生成に失敗しました。' },
      { status: 500 }
    );
  } catch (error) {
    console.error('Error generating logo:', error);
    return NextResponse.json(
      { error: 'サーバーエラーが発生しました。' },
      { status: 500 }
    );
  }
}
