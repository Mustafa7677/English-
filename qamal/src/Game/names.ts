/** Names of people: those that bots take, and what a player may write. */
export const BOT_NAMES = ['Алтай', 'Барыс', 'Ертіс', 'Жорға', 'Көкбөрі', 'Қыран', 'Мерген', 'Найзағай', 'Отырар', 'Сайгүлік', 'Сарыарқа', 'Тұлпар', 'Ұлытау', 'Шапқын', 'Шоқан', 'Тайбурыл'];
/** Most letters of a name. */
export const NAME = 16;
/** One line without gaps at its ends. */
export const tidy = (s: string): string => [...s.replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, NAME).join('').trim();
