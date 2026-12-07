// 保存はブラウザの localStorage に
const key = (k) => 'pointgame_preview_' + k;
export const getItemAsync = async (k) => localStorage.getItem(key(k));
export const setItemAsync = async (k, v) => localStorage.setItem(key(k), v);
export const deleteItemAsync = async (k) => localStorage.removeItem(key(k));
