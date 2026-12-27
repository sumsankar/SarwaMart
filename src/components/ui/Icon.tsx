import React from 'react';
import Feather from 'react-native-vector-icons/Feather';

type FeatherName = string;

const ICON_MAP: Record<string, FeatherName> = {
  home: 'home', package: 'package', invoice: 'file-text',
  bell: 'bell', menu: 'menu', search: 'search', filter: 'filter',
  plus: 'plus', chevronR: 'chevron-right', chevronL: 'chevron-left',
  chevronD: 'chevron-down', chevronU: 'chevron-up', back: 'arrow-left', arrowR: 'arrow-right',
  lock: 'lock', phone: 'phone',
  user: 'user', check: 'check', checkCircle: 'check-circle',
  x: 'x', xCircle: 'x-circle', clock: 'clock', mapPin: 'map-pin',
  fish: 'activity', gavel: 'tool', star: 'star', shield: 'shield',
  camera: 'camera', share: 'share-2', heart: 'heart', edit: 'edit-2',
  logout: 'log-out', send: 'send', msgCircle: 'message-circle',
  receipt: 'file-text', team: 'users', help: 'help-circle',
  globe: 'globe', info: 'info', download: 'download', more: 'more-horizontal',
  trash: 'trash-2', alert: 'alert-triangle', refresh: 'refresh-cw',
  basket: 'shopping-bag', sliders: 'sliders', checkSquare: 'check-square',
  thumbsUp: 'thumbs-up', thumbsDown: 'thumbs-down', repeat: 'repeat', counter: 'repeat', negotiate: 'repeat',
  anchor: 'anchor', droplet: 'droplet', store: 'shopping-bag', cart: 'shopping-cart',
  building: 'briefcase', person: 'user', pencil: 'edit-2',
};

interface Props {
  name: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export const Icon: React.FC<Props> = ({ name, size = 20, color = '#1A1C2E', strokeWidth = 2 }) => {
  const iconName = ICON_MAP[name] ?? 'circle';
  return <Feather name={iconName} size={size} color={color} />;
};
