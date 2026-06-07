import NetInfo from '@react-native-community/netinfo';

export async function getIsOnline() {
  try {
    const state = await NetInfo.fetch();
    return Boolean(state.isConnected) && state.isInternetReachable !== false;
  } catch {
    return false;
  }
}

export function subscribeNetwork(callback: (isOnline: boolean) => void) {
  return NetInfo.addEventListener((state) => {
    callback(Boolean(state.isConnected) && state.isInternetReachable !== false);
  });
}
