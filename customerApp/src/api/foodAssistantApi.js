import Config from 'react-native-config';
import api from './axios';

export const isFoodAssistantEnabled =
  Config.CUSTOMER_AI_ASSISTANT_ENABLED === 'true';

export const askFoodAssistant = async prompt => {
  console.log('Food Assistant Enabled:', isFoodAssistantEnabled);

  if (!isFoodAssistantEnabled) {
    throw new Error('FoodMitra Food Guide is not configured.');
  }

  if (typeof prompt !== 'string' || !prompt.trim()) {
    throw new Error('Please enter a valid food question.');
  }

  try {
    const response = await api.post('/customers/food-assistant', {
      prompt: prompt.trim(),
    });

    console.log('Food Assistant API Response:', response.data);

    const result = response.data?.data;

    if (
      response.data?.success !== true ||
      typeof result?.answer !== 'string' ||
      !Array.isArray(result?.recommendations) ||
      result.recommendations.some(
        item => !item || typeof item !== 'object' || !(item.id || item._id),
      )
    ) {
      throw new Error('The Food Guide returned an invalid response.');
    }

    return result;
  } catch (error) {
    console.error(
      'Food Assistant Error:',
      error.response?.status,
      error.response?.data || error.message,
    );

    throw error;
  }
};
