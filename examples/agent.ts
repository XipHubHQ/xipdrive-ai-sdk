import { createClient } from '@xiphub/xipdrive-sdk';
import { xipDriveTools } from '@xiphub/xipdrive-ai-sdk';
import { generateText, isStepCount } from 'ai';

const client = createClient({ apiKey: process.env.XIPDRIVE_API_KEY! });

const { text } = await generateText({
  model: process.env.MODEL!,
  tools: xipDriveTools(client),
  stopWhen: isStepCount(5),
  prompt: `List the files in the team folder ${process.env.SPACE_ID}`,
});

console.log(text);
