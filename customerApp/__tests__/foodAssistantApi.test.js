jest.mock('react-native-config', () => ({
  __esModule: true,
  default: { CUSTOMER_AI_ASSISTANT_ENABLED: 'true' },
}));

jest.mock('../src/api/axios', () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

import api from '../src/api/axios';
import { askFoodAssistant } from '../src/api/foodAssistantApi';

test('sends a prompt to the authenticated Food Guide endpoint and returns real results', async () => {
  const result = {
    answer: 'A spicy vegetarian meal may suit you.',
    recommendations: [{ id: 'dish-1', name: 'Paneer Tikka' }],
  };
  api.post.mockResolvedValue({
    data: { success: true, data: result },
  });

  await expect(askFoodAssistant('  Find something spicy  ')).resolves.toEqual(
    result,
  );
  expect(api.post).toHaveBeenCalledWith('/customers/food-assistant', {
    prompt: 'Find something spicy',
  });
});

test('rejects malformed Food Guide responses instead of showing fake results', async () => {
  api.post.mockResolvedValue({
    data: {
      success: true,
      data: {
        answer: 'A response without valid recommendations',
        recommendations: [{ name: 'Unlinked dish' }],
      },
    },
  });

  await expect(askFoodAssistant('Find lunch')).rejects.toThrow(
    'The Food Guide returned an invalid response.',
  );
});
