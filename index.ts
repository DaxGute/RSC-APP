// App entry point (see package.json "main"). Must load gesture-handler and reanimated first.
import 'react-native-gesture-handler';
import 'react-native-reanimated';
import * as SplashScreen from 'expo-splash-screen';
import { registerRootComponent } from 'expo';
import App from './App';

// Keep the native splash up until the map loading overlay has painted.
void SplashScreen.preventAutoHideAsync().catch((err) => {
  console.error('[SplashScreen.preventAutoHideAsync]', err);
});

registerRootComponent(App);
