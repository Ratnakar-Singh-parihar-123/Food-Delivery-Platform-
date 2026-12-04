import Config from 'react-native-config';
import api from './axios';

export const isFoodAssistantEnabled =
  Config.CUSTOMER_AI_ASSISTANT_ENABLED === 'true';

export const askFoodAssistant = async prompt => {
  if (!isFoodAssistantEnabled) {
    throw new Error('FoodMitra Food Guide is not configured.');
  }

  const response = await api.post('/customers/food-assistant', {
    prompt: prompt.trim(),
  });
  const result = response.data?.data;

  if (
    response.data?.success === false ||
    typeof result?.answer !== 'string' ||
    !Array.isArray(result?.recommendations) ||
    result.recommendations.some(
      item =>
        !item ||
        typeof item !== 'object' ||
        !(item.id || item._id),
    )
  ) {
    throw new Error('The Food Guide returned an invalid response.');
  }

  return result;
};
