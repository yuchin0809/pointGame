import * as Notifications from 'expo-notifications';

// 毎日19時に1回だけ。送りすぎると通知を切られるので1日1回まで
export async function scheduleDaily() {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.scheduleNotificationAsync({
    content: { title: 'PointGame', body: '今日のログインボーナスがもらえるよ' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 19, minute: 0 },
  });
}
