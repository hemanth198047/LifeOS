import React from 'react';
import { Image } from 'react-native';

/** 3D icons from Microsoft Fluent UI Emoji (MIT, see assets/icons3d/LICENSE.txt). Bundled, so no network is needed. */
const I = {
  tasks: require('../../assets/icons3d/check_mark_button.png'), games: require('../../assets/icons3d/video_game.png'), study: require('../../assets/icons3d/open_book.png'),
  habits: require('../../assets/icons3d/fire.png'), notes: require('../../assets/icons3d/memo.png'), focus: require('../../assets/icons3d/stopwatch.png'),
  calendar: require('../../assets/icons3d/spiral_calendar.png'), goals: require('../../assets/icons3d/direct_hit.png'), chat: require('../../assets/icons3d/speech_balloon.png'),
  money: require('../../assets/icons3d/money_bag.png'), brain: require('../../assets/icons3d/brain.png'), family: require('../../assets/icons3d/family.png'),
  settings: require('../../assets/icons3d/gear.png'), trophy: require('../../assets/icons3d/trophy.png'), idea: require('../../assets/icons3d/light_bulb.png'),
  chart: require('../../assets/icons3d/bar_chart.png'), books: require('../../assets/icons3d/books.png'), alarm: require('../../assets/icons3d/alarm_clock.png'),
  heart: require('../../assets/icons3d/heart_with_ribbon.png'), robot: require('../../assets/icons3d/robot.png'), home: require('../../assets/icons3d/family.png'), handshake: require('../../assets/icons3d/handshake.png'),
};
export type Icon3DName = keyof typeof I;
export function Icon3D({ name, size = 40 }: { name: Icon3DName; size?: number }) {
  return <Image source={I[name]} style={{ width: size, height: size }} resizeMode="contain" accessibilityElementsHidden importantForAccessibility="no" />;
}
/** Which 3D icon each group of screens uses. */
export const GROUP_ICON: Record<string, Icon3DName> = { Everyday: 'tasks', Plan: 'calendar', 'Work (online)': 'notes', 'Life (online)': 'heart', 'Learning (online)': 'study', Insight: 'chart', 'AI and system': 'robot' };
