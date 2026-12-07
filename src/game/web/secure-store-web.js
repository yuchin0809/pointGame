// ブラウザ版だけで使う expo-secure-store の代わり（ブラウザの localStorage に保存）
export const getItemAsync = async (key) => window.localStorage.getItem(key);
export const setItemAsync = async (key, value) => window.localStorage.setItem(key, value);
