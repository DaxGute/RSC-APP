/**
 * Root shell: three bottom tabs (map, graph, education) over shared SSF air-quality data.
 * Tabs stay mounted but hidden so map/graph state survives tab switches.
 */

import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { AqiGraphScreen } from './components/graph/AqiGraphScreen';
import { EducationHubScreen } from './components/education/EducationHubScreen';
import { GlobalLanguageSwitch } from './components/shell/GlobalLanguageSwitch';
import { InitialLoadSplash } from './components/shell/InitialLoadSplash';
import { useMapLoadCover } from './components/shell/useMapLoadCover';
import { type MapLoadSource } from './lib/shell/mapLoadActivity';
import { ModelProjectionMap } from './components/map/projection/ModelProjectionMap';
import { SsfAirQualityScreen } from './components/map/SsfAirQualityScreen';
import { regionFromSensorData } from './lib/map/mapRegionFromData';
import { LanguageProvider, useAppLanguage } from './contexts/LanguageProvider';
import { useAqiNotificationOpen } from './hooks/useAqiNotificationOpen';
import { useSsfAirQuality } from './hooks/useSsfAirQuality';
import { ensureAnonymousSession } from './lib/shell/supabase';

/** Space reserved above the floating root tab bar (tab pane bottom inset). */
const ROOT_TAB_BAR_RESERVED_HEIGHT = 62;
/** Top corner radius on the floating root tab bar. */
const ROOT_TAB_BAR_TOP_RADIUS = 16;

/** Bottom navigation destinations. */
type RootTab = 'map' | 'graph' | 'education';

/** Tab screens, overlay map modal, and tab bar. Requires SafeAreaProvider ancestor. */
const rootTabA11y = {
  en: {
    map: 'Open map tab',
    graph: 'Open graph tab',
    education: 'Open education tab',
  },
  es: {
    map: 'Abrir la pestaña del mapa',
    graph: 'Abrir la pestaña de gráficas',
    education: 'Abrir la pestaña de educación',
  },
} as const;

function AppContent() {
  const insets = useSafeAreaInsets();
  const { language, isReady: languageReady } = useAppLanguage();
  const tabA11y = rootTabA11y[language];
  const notificationOpen = useAqiNotificationOpen();
  const [activeTab, setActiveTab] = useState<RootTab>('map');
  const {
    sensors,
    kriging,
    loading,
    error,
    timelineTimesAsc,
    timelineIndex,
    setTimelineIndex,
    selectRecordedTime,
    viewingLive,
    timelineLoading,
    insufficientData,
    liveAverageAqi,
    averageAqiTimeseries,
    purpleAir,
    clarity,
    loadSources,
    ingestSensorReadings,
    ingestDailySnapshots,
  } = useSsfAirQuality();
  const [localLoadSources, setLocalLoadSources] = useState<MapLoadSource[]>([]);
  const onLocalLoadSources = useCallback((sources: MapLoadSource[]) => {
    setLocalLoadSources(sources);
  }, []);
  // Hold the painted map until the splash is opaque and the next snapshot is ready.
  const liveMap = useMemo(
    () => ({
      sensors,
      kriging,
      purpleAir,
      clarity,
      loading,
      error,
      timelineTimesAsc,
      timelineIndex,
      viewingLive,
      timelineLoading,
      insufficientData,
      averageAqiTimeseries,
    }),
    [
      averageAqiTimeseries,
      clarity,
      error,
      insufficientData,
      kriging,
      loading,
      purpleAir,
      sensors,
      timelineIndex,
      timelineLoading,
      timelineTimesAsc,
      viewingLive,
    ],
  );
  const mapBusy = loading || timelineLoading || localLoadSources.length > 0 || loadSources.length > 0;
  const { presented, splashVisible, loadCoverOpaque, onSplashFullyShown } = useMapLoadCover({
    coverOnThisTab: activeTab === 'map',
    busy: mapBusy,
    live: liveMap,
  });
  const splashSources = localLoadSources.length > 0 ? localLoadSources : loadSources;
  const nativeSplashHiddenRef = useRef(false);
  /** Drop the native launch splash once, after the map loading overlay is on screen. */
  const hideNativeSplash = useCallback(() => {
    if (nativeSplashHiddenRef.current) return;
    nativeSplashHiddenRef.current = true;
    void SplashScreen.hideAsync().catch((err) => {
      console.error('[SplashScreen.hideAsync]', err);
    });
  }, []);
  const handleSplashFullyShown = useCallback(() => {
    onSplashFullyShown();
    hideNativeSplash();
  }, [hideNativeSplash, onSplashFullyShown]);
  const [modelProjectionOpen, setModelProjectionOpen] = useState(false);
  const handleModelProjectionOpenChange = useCallback((open: boolean) => {
    setModelProjectionOpen(open);
  }, []);
  const mapRegion = useMemo(
    () => regionFromSensorData(presented.sensors, presented.kriging),
    [presented.kriging, presented.sensors],
  );

  // Full-screen projection map is map-tab UI; close it when leaving that context.
  useEffect(() => {
    setModelProjectionOpen(false);
  }, [activeTab]);

  // A tapped alert opens the map even if another tab or the projection overlay was showing.
  useEffect(() => {
    if (notificationOpen == null) return;
    setActiveTab('map');
    setModelProjectionOpen(false);
  }, [notificationOpen]);

  // If the map overlay never appears, still release the native splash after first paint.
  useEffect(() => {
    if (!languageReady) return;
    if (!splashVisible) hideNativeSplash();
  }, [hideNativeSplash, languageReady, splashVisible]);

  return (
    <View style={styles.appRoot}>
      <View style={styles.screenContainer}>
        {/* Stacked panes: hidden tabs keep opacity 0 and ignore touches but stay mounted. */}
        <View
          style={[styles.tabPane, activeTab === 'map' ? styles.tabPaneVisible : styles.tabPaneHidden]}
          pointerEvents={activeTab === 'map' ? 'auto' : 'none'}
        >
          <SsfAirQualityScreen
            sensors={presented.sensors}
            kriging={presented.kriging}
            purpleAir={presented.purpleAir}
            clarity={presented.clarity}
            loading={presented.loading}
            error={presented.error}
            timelineTimesAsc={presented.timelineTimesAsc}
            timelineIndex={presented.timelineIndex}
            onTimelineIndexChange={setTimelineIndex}
            onSelectRecordedTime={selectRecordedTime}
            viewingLive={presented.viewingLive}
            timelineLoading={presented.timelineLoading}
            insufficientData={presented.insufficientData}
            averageAqiTimeseries={presented.averageAqiTimeseries}
            modelProjectionOpen={modelProjectionOpen}
            onModelProjectionOpenChange={handleModelProjectionOpenChange}
            loadCoverOpaque={loadCoverOpaque}
            onLocalLoadSources={onLocalLoadSources}
            onIngestSensorReadings={ingestSensorReadings}
            onIngestDailySnapshots={ingestDailySnapshots}
            notificationOpen={notificationOpen}
          />
        </View>
        <View
          style={[styles.tabPane, activeTab === 'graph' ? styles.tabPaneVisible : styles.tabPaneHidden]}
          pointerEvents={activeTab === 'graph' ? 'auto' : 'none'}
        >
          <AqiGraphScreen
            purpleAir={purpleAir}
            clarity={clarity}
            timelineTimesAsc={timelineTimesAsc}
            timelineIndex={timelineIndex}
            liveAverageAqi={liveAverageAqi}
            loading={timelineLoading}
          />
        </View>
        <View
          style={[styles.tabPane, activeTab === 'education' ? styles.tabPaneVisible : styles.tabPaneHidden]}
          pointerEvents={activeTab === 'education' ? 'auto' : 'none'}
        >
          <EducationHubScreen />
        </View>
      </View>
      {modelProjectionOpen ? (
        <ModelProjectionMap
          visible={modelProjectionOpen}
          onClose={() => setModelProjectionOpen(false)}
          mapKriging={presented.kriging}
          mapSensors={presented.sensors}
          mapRegion={mapRegion}
          timelineTimesAsc={presented.timelineTimesAsc}
          viewingLive={presented.viewingLive}
        />
      ) : null}
      <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <Pressable
          onPress={() => setActiveTab('map')}
          style={({ pressed }) => [styles.tabButton, pressed && styles.tabButtonPressed]}
          accessibilityRole="button"
          accessibilityLabel={tabA11y.map}
        >
          <Ionicons name={activeTab === 'map' ? 'map' : 'map-outline'} size={22} color={activeTab === 'map' ? '#0f172a' : '#64748b'} />
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('graph')}
          style={({ pressed }) => [styles.tabButton, pressed && styles.tabButtonPressed]}
          accessibilityRole="button"
          accessibilityLabel={tabA11y.graph}
        >
          <Ionicons
            name={activeTab === 'graph' ? 'bar-chart' : 'bar-chart-outline'}
            size={22}
            color={activeTab === 'graph' ? '#0f172a' : '#64748b'}
          />
        </Pressable>
        <Pressable
          onPress={() => setActiveTab('education')}
          style={({ pressed }) => [styles.tabButton, pressed && styles.tabButtonPressed]}
          accessibilityRole="button"
          accessibilityLabel={tabA11y.education}
        >
          <Ionicons
            name={activeTab === 'education' ? 'school' : 'school-outline'}
            size={22}
            color={activeTab === 'education' ? '#0f172a' : '#64748b'}
          />
        </Pressable>
      </View>
      <InitialLoadSplash
        visible={!languageReady || splashVisible}
        sources={splashSources}
        onFullyShown={handleSplashFullyShown}
      />
    </View>
  );
}

/** Providers and Supabase anonymous auth. Native splash is hidden from AppContent. */
export default function App() {
  useEffect(() => {
    void ensureAnonymousSession().catch((err) => {
      console.error('[ensureAnonymousSession]', err);
    });
  }, []);

  return (
    <GestureHandlerRootView style={styles.gestureRoot}>
      <SafeAreaProvider>
        <LanguageProvider>
          <AppContent />
          <GlobalLanguageSwitch />
          <StatusBar style="dark" />
        </LanguageProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  gestureRoot: { flex: 1, backgroundColor: '#fbf7fb' },
  appRoot: { flex: 1, position: 'relative', backgroundColor: '#fbf7fb' },
  screenContainer: {
    flex: 1,
    position: 'relative',
  },
  // Absolute stack leaves room for the floating tab bar at the bottom.
  tabPane: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: ROOT_TAB_BAR_RESERVED_HEIGHT,
  },
  tabPaneVisible: {
    opacity: 1,
    zIndex: 1,
  },
  tabPaneHidden: {
    opacity: 0,
    zIndex: 0,
  },
  tabBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 200,
    borderTopLeftRadius: ROOT_TAB_BAR_TOP_RADIUS,
    borderTopRightRadius: ROOT_TAB_BAR_TOP_RADIUS,
    paddingTop: 8,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#0f172a',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 200,
  },
  tabButton: {
    minWidth: 92,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: 12,
  },
  tabButtonPressed: {
    opacity: 0.86,
  },
});
