// iPhoneの上（時計のところ）と下（ホームバー）のすき間をまねる
import { View } from 'react-native';
export const SafeAreaProvider = ({ children }) => children;
export const SafeAreaView = ({ style, children }) => <View style={[{ flex: 1, paddingTop: 47, paddingBottom: 34 }, style]}>{children}</View>;
