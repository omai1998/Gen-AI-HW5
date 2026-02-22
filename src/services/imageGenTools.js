export const GENERATE_IMAGE_TOOL = {
  functionDeclarations: [
    {
      name: 'generateImage',
      description:
        'Generate an image from a text prompt. Optionally use a reference/anchor image (that the user has attached) to guide the style, composition, or subject. Use when the user asks to create, generate, draw, or make an image, picture, or artwork.',
      parameters: {
        type: 'OBJECT',
        properties: {
          prompt: {
            type: 'STRING',
            description: 'Detailed text description of the image to generate. Be specific about style, colors, composition, and subject.',
          },
          useReferenceImage: {
            type: 'BOOLEAN',
            description:
              'Set to true if the user has attached an image and wants the generated image to be inspired by or based on it (style, composition, subject).',
          },
        },
        required: ['prompt'],
      },
    },
  ],
};
