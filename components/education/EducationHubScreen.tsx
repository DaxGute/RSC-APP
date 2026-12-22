/**
 * Education tab screen (rendered from App.tsx).
 *
 * Scrollable page: PM2.5 primer with a source illustration, expandable EPA AQI category
 * table, interactive health impacts (AqiHealthExplorer), and how-to videos that open in a modal player. Copy and
 * level metadata come from lib/education/educationContent; resets expanded rows and the open video on language change.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Alert,
  Dimensions,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useAppLanguage } from '../../contexts/LanguageProvider';
import { GLOBAL_LANGUAGE_SWITCH_CLEARANCE } from '../shell/GlobalLanguageSwitch';
import {
  buildEducationFeedbackMailto,
  buildYouTubeEmbedHtml,
  educationCopy,
  educationTheme,
  EDUCATION_PAGE_PADDING_H,
  EDUCATION_FEEDBACK_EMAIL,
  EDUCATION_PRIVACY_POLICY_URL,
  youtubeThumbnailUri,
  YOUTUBE_EMBED_ORIGIN,
  type EducationAqiLevel,
  type EducationAqiLevelId,
  type EducationVideoItem,
} from '../../lib/education/educationContent';
import { AqiHealthExplorer } from './AqiHealthExplorer';
import { PmSourceIllustration } from './PmSourceIllustration';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

/** Height and slide animation when an AQI category opens or closes. */
const EXPAND_DURATION_MS = 460;
/** Full-width collapsed band. Tall enough for a two-line category name. */
const COLLAPSED_BAR_HEIGHT = 60;
/** Colored rail the category name settles into once the row is open. */
const LEFT_COL_WIDTH = 118;
/** Page inset the category bands cancel so they run edge to edge. */
const EDUCATION_CONTENT_PADDING_H = EDUCATION_PAGE_PADDING_H;
/** Keeps a centered collapsed label clear of the chevron on both sides. */
const COLLAPSED_LABEL_GUTTER = 44;
/** Horizontal padding of the label once it sits in the side rail. */
const EXPANDED_LABEL_GUTTER = 8;
/** Range line plus the gap above it. Matches the hidden measurer. */
const RANGE_BLOCK_HEIGHT = 18;

/** WebView player for the video modal (embed HTML from educationContent, autoplay on). */
function YouTubeEmbed({ videoId }: { videoId: string }) {
  return (
    <WebView
      source={{
        html: buildYouTubeEmbedHtml(videoId),
        baseUrl: YOUTUBE_EMBED_ORIGIN,
      }}
      style={styles.videoPlayer}
      allowsFullscreenVideo
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      javaScriptEnabled
      domStorageEnabled
      originWhitelist={['*']}
    />
  );
}

type EducationSectionProps = {
  stepLabel: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
};

/** Numbered page section (PM, AQI table, health explorer, videos). */
function EducationSection({ stepLabel, title, subtitle, children }: EducationSectionProps) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionStepLabel}>{stepLabel}</Text>
      <Text style={styles.sectionTitle}>{title}</Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

type VideoLearningCardProps = {
  video: EducationVideoItem;
  tapHint: string;
  onPress: () => void;
};

/** Thumbnail row; tap opens VideoPlayerModal. */
function VideoLearningCard({ video, tapHint, onPress }: VideoLearningCardProps) {
  return (
    <View style={styles.videoRow}>
      <Pressable
        onPress={onPress}
        style={styles.videoRowPressable}
        accessibilityRole="button"
        accessibilityLabel={`${video.title}. ${tapHint}`}
      >
        <View style={styles.videoRowMain}>
          <Image source={{ uri: youtubeThumbnailUri(video.videoId) }} style={styles.videoThumbnail} />
          <View style={styles.videoRowText}>
            <Text style={styles.videoTitle} numberOfLines={2}>
              {video.title}
            </Text>
            <Text style={styles.videoHint}>{tapHint}</Text>
          </View>
          <Ionicons name="play" size={16} color={educationTheme.titleColor} />
        </View>
      </Pressable>
    </View>
  );
}

type VideoPlayerModalProps = {
  video: EducationVideoItem | null;
  closeLabel: string;
  onClose: () => void;
};

/** Dimmed overlay with a 16:9 player. The WebView mounts after the modal is shown so autoplay runs on each open. */
function VideoPlayerModal({ video, closeLabel, onClose }: VideoPlayerModalProps) {
  const insets = useSafeAreaInsets();
  const [playerMounted, setPlayerMounted] = useState(false);

  useEffect(() => {
    if (video == null) setPlayerMounted(false);
  }, [video]);

  return (
    <Modal
      visible={video != null}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
      onShow={() => setPlayerMounted(true)}
    >
      <View style={styles.videoModalRoot}>
        <Pressable
          style={styles.videoModalBackdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
        />
        {video ? (
          <View
            style={[
              styles.videoModalCard,
              {
                marginHorizontal: 20,
                marginTop: insets.top + 12,
                marginBottom: insets.bottom + 12,
              },
            ]}
          >
            <View style={styles.videoModalHeader}>
              <Text style={styles.videoModalTitle} numberOfLines={2}>
                {video.title}
              </Text>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={closeLabel}
                hitSlop={8}
                style={styles.videoModalClose}
              >
                <Ionicons name="close" size={22} color={educationTheme.titleColor} />
              </Pressable>
            </View>
            <View style={styles.videoModalPlayer}>
              {playerMounted ? <YouTubeEmbed key={video.videoId} videoId={video.videoId} /> : null}
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

type AqiLevelBodyProps = {
  level: EducationAqiLevel;
  showSensitiveGroups: boolean;
  sensitiveGroupsTitle: string;
  sensitiveGroups: string[];
};

/** Advice, sensitive-group list, and action chips shown beside an open category. */
function AqiLevelDetails({
  level,
  showSensitiveGroups,
  sensitiveGroupsTitle,
  sensitiveGroups,
}: AqiLevelBodyProps) {
  return (
    <>
      {level.advice.map((line) => (
        <Text key={`${level.id}-${line}`} style={styles.adviceLine}>
          {'\u2022'} {line}
        </Text>
      ))}
      {showSensitiveGroups ? (
        <View style={styles.sensitiveSection}>
          <Text style={styles.sensitiveTitle}>{sensitiveGroupsTitle}</Text>
          {sensitiveGroups.map((group) => (
            <Text key={group} style={styles.sensitiveItem}>
              {'\u2022'} {group}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={styles.actionWrap}>
        {level.actions.map((action) => (
          <View key={`${level.id}-${action}`} style={styles.actionTag}>
            <Text style={styles.actionTagText}>{action}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

type AqiCategoryRowProps = {
  level: EducationAqiLevel;
  expanded: boolean;
  showSensitiveGroups: boolean;
  sensitiveGroupsTitle: string;
  sensitiveGroups: string[];
  onToggle: () => void;
};

/**
 * Full-width AQI band. Opening shrinks the color to a left rail (the name rides
 * with it) while the guidance sheet slides in from the right. One pressable
 * covers the row, so a second tap on an open category closes it.
 * Only one row expanded at a time (controlled by EducationHubScreen).
 */
function AqiCategoryRow({
  level,
  expanded,
  showSensitiveGroups,
  sensitiveGroupsTitle,
  sensitiveGroups,
  onToggle,
}: AqiCategoryRowProps) {
  const renderDetails = () => (
    <AqiLevelDetails
      level={level}
      showSensitiveGroups={showSensitiveGroups}
      sensitiveGroupsTitle={sensitiveGroupsTitle}
      sensitiveGroups={sensitiveGroups}
    />
  );
  const progress = useSharedValue(expanded ? 1 : 0);
  const rowWidth = useSharedValue(Dimensions.get('window').width);
  /** Measured off-screen so height can grow from the band to the full guidance. */
  const bodyHeight = useSharedValue(0);

  useEffect(() => {
    progress.value = withTiming(expanded ? 1 : 0, {
      duration: EXPAND_DURATION_MS,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
  }, [expanded, progress]);

  const onRowLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextWidth = Math.round(event.nativeEvent.layout.width);
      if (nextWidth > 0 && nextWidth !== rowWidth.value) {
        rowWidth.value = nextWidth;
      }
    },
    [rowWidth],
  );

  const onBodyLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const nextHeight = Math.ceil(event.nativeEvent.layout.height);
      if (nextHeight > 0 && nextHeight !== bodyHeight.value) {
        bodyHeight.value = nextHeight;
      }
    },
    [bodyHeight],
  );

  const containerStyle = useAnimatedStyle(() => {
    const expandedHeight = bodyHeight.value > 0 ? bodyHeight.value : COLLAPSED_BAR_HEIGHT;
    return {
      height: interpolate(
        progress.value,
        [0, 1],
        [COLLAPSED_BAR_HEIGHT, expandedHeight],
        Extrapolation.CLAMP,
      ),
    };
  });

  const colorStyle = useAnimatedStyle(() => ({
    width: interpolate(progress.value, [0, 1], [rowWidth.value, LEFT_COL_WIDTH], Extrapolation.CLAMP),
  }));

  const labelInsetStyle = useAnimatedStyle(() => ({
    paddingHorizontal: interpolate(
      progress.value,
      [0, 1],
      [COLLAPSED_LABEL_GUTTER, EXPANDED_LABEL_GUTTER],
      Extrapolation.CLAMP,
    ),
  }));

  const rangeStyle = useAnimatedStyle(() => ({
    height: interpolate(progress.value, [0.15, 1], [0, RANGE_BLOCK_HEIGHT], Extrapolation.CLAMP),
    opacity: interpolate(progress.value, [0.3, 0.75], [0, 1], Extrapolation.CLAMP),
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(
          progress.value,
          [0, 1],
          [Math.max(0, rowWidth.value - LEFT_COL_WIDTH), 0],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  const copyStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.02, 0.32], [0, 1], Extrapolation.CLAMP),
    transform: [
      {
        translateX: interpolate(progress.value, [0, 1], [36, 0], Extrapolation.CLAMP),
      },
    ],
  }));

  const chevronSpinStyle = useAnimatedStyle(() => ({
    transform: [
      {
        rotate: `${interpolate(progress.value, [0, 1], [0, 180], Extrapolation.CLAMP)}deg`,
      },
    ],
  }));

  const chevronOnColorStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.04, 0.22], [1, 0], Extrapolation.CLAMP),
  }));

  const chevronOnSheetStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.04, 0.22], [0, 1], Extrapolation.CLAMP),
  }));

  return (
    <View style={styles.tableRow}>
      <Pressable
        onPress={onToggle}
        onLayout={onRowLayout}
        style={({ pressed }) => [styles.rowPressable, pressed && styles.rowPressed]}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${level.label}, ${level.range}`}
      >
        <Animated.View style={[styles.rowClip, containerStyle]}>
          <Animated.View
            pointerEvents="none"
            style={[styles.colorPanel, { backgroundColor: level.leftColor }, colorStyle]}
          >
            <Animated.View style={[styles.labelInset, labelInsetStyle]}>
              <Text style={[styles.levelLabel, { color: level.barFg }]}>{level.label}</Text>
              <Animated.View style={[styles.rangeWrap, rangeStyle]}>
                <Text style={[styles.levelRange, { color: level.barFg }]}>{level.range}</Text>
              </Animated.View>
            </Animated.View>
          </Animated.View>

          <Animated.View pointerEvents="none" style={[styles.sheet, sheetStyle]}>
            <Animated.View style={copyStyle}>
              <View style={styles.levelRight}>{renderDetails()}</View>
            </Animated.View>
          </Animated.View>

          <Animated.View style={[styles.chevron, chevronSpinStyle]} pointerEvents="none">
            <Animated.View style={chevronOnColorStyle}>
              <Ionicons name="chevron-down" size={18} color={level.barFg} />
            </Animated.View>
            <Animated.View style={[styles.chevronOnSheet, chevronOnSheetStyle]}>
              <Ionicons name="chevron-down" size={18} color="#64748b" />
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </Pressable>

      {/* Invisible copy of the open layout — drives height without taking touches. */}
      <View
        style={styles.measureHost}
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        collapsable={false}
      >
        <View style={styles.measureRow} onLayout={onBodyLayout} collapsable={false}>
          <View style={styles.measureLeft}>
            <Text style={[styles.levelLabel, { color: level.barFg }]}>{level.label}</Text>
            <Text style={[styles.levelRange, { color: level.barFg }]}>{level.range}</Text>
          </View>
          <View style={styles.measureRight}>{renderDetails()}</View>
        </View>
      </View>
    </View>
  );
}

export function EducationHubScreen() {
  const { language } = useAppLanguage();
  const [expandedLevelId, setExpandedLevelId] = useState<EducationAqiLevelId | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [healthExplorerScrubbing, setHealthExplorerScrubbing] = useState(false);
  const copy = educationCopy[language];

  // Collapse accordion/video state when the display language changes so visible labels update instantly.
  useEffect(() => {
    setActiveVideoId(null);
    setExpandedLevelId(null);
  }, [language]);

  const onToggleRow = useCallback((levelId: EducationAqiLevelId) => {
    setExpandedLevelId((current) => (current === levelId ? null : levelId));
  }, []);

  const onOpenVideo = useCallback((videoId: string) => {
    setActiveVideoId(videoId);
  }, []);

  const onCloseVideo = useCallback(() => {
    setActiveVideoId(null);
  }, []);

  const onPrivacyPress = useCallback(() => {
    void Linking.openURL(EDUCATION_PRIVACY_POLICY_URL).catch(() => {
      /* ignore */
    });
  }, []);

  const onFeedbackPress = useCallback(() => {
    const mailto = buildEducationFeedbackMailto(language);

    const showFeedbackFallback = () => {
      Alert.alert(
        copy.footerFeedbackFallbackTitle,
        copy.footerFeedbackFallbackMessage.replace('{email}', EDUCATION_FEEDBACK_EMAIL),
        [
          {
            text: copy.footerFeedbackCopyButton,
            onPress: () => {
              void Share.share({
                message: EDUCATION_FEEDBACK_EMAIL,
                title: copy.footerFeedbackFallbackTitle,
              }).catch(() => {
                /* ignore */
              });
            },
          },
          { text: copy.footerFeedbackOkButton, style: 'cancel' },
        ],
      );
    };

    void (async () => {
      try {
        const canOpen = await Linking.canOpenURL(mailto);
        if (!canOpen) {
          showFeedbackFallback();
          return;
        }
        await Linking.openURL(mailto);
      } catch {
        showFeedbackFallback();
      }
    })();
  }, [copy, language]);

  const activeVideo = copy.videos.find((video) => video.videoId === activeVideoId) ?? null;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!healthExplorerScrubbing}
      >
        <View style={styles.header}>
          <Text style={styles.pageTitle}>{copy.pageTitle}</Text>
          <Text style={styles.pageSubtitle}>{copy.pageSubtitle}</Text>
        </View>

        <EducationSection stepLabel={copy.pmSectionLabel} title={copy.pmTitle}>
          {copy.pmBody.map((paragraph) => (
            <Text key={paragraph} style={styles.bodyText}>
              {paragraph}
            </Text>
          ))}
          <PmSourceIllustration />
        </EducationSection>

        <EducationSection
          stepLabel={copy.aqiSectionLabel}
          title={copy.aqiSectionTitle}
          subtitle={copy.aqiSectionSubtitle}
        >
          <View style={styles.aqiTable}>
            {copy.aqiLevels.map((level) => (
              <AqiCategoryRow
                key={level.id}
                level={level}
                expanded={expandedLevelId === level.id}
                showSensitiveGroups={level.id === 'usg'}
                sensitiveGroupsTitle={copy.sensitiveGroupsTitle}
                sensitiveGroups={copy.sensitiveGroups}
                onToggle={() => onToggleRow(level.id)}
              />
            ))}
          </View>
        </EducationSection>

        <EducationSection
          stepLabel={copy.healthSectionLabel}
          title={copy.healthSectionTitle}
          subtitle={copy.healthSectionSubtitle}
        >
          <AqiHealthExplorer copy={copy.healthExplorer} onScrubbingChange={setHealthExplorerScrubbing} />
        </EducationSection>

        <EducationSection
          stepLabel={copy.videoSectionLabel}
          title={copy.videoSectionTitle}
          subtitle={copy.videoSectionSubtitle}
        >
          <View style={styles.videoList}>
            {copy.videos.map((video) => (
              <VideoLearningCard
                key={video.videoId}
                video={video}
                tapHint={copy.videoTapHint}
                onPress={() => onOpenVideo(video.videoId)}
              />
            ))}
          </View>
        </EducationSection>

        <View style={styles.pageFooter}>
          <View style={styles.pageFooterLinks}>
            <Pressable
              onPress={onPrivacyPress}
              accessibilityRole="link"
              accessibilityLabel={copy.footerPrivacyLabel}
              hitSlop={6}
            >
              <Text style={styles.pageFooterLink}>{copy.footerPrivacyLabel}</Text>
            </Pressable>
            <Text style={styles.pageFooterSeparator}>·</Text>
            <Pressable
              onPress={onFeedbackPress}
              accessibilityRole="link"
              accessibilityLabel={copy.footerFeedbackLabel}
              hitSlop={6}
            >
              <Text style={styles.pageFooterLink}>{copy.footerFeedbackLabel}</Text>
            </Pressable>
          </View>
          <Text style={styles.pageFooterCopyright}>{copy.footerCopyright}</Text>
        </View>
      </ScrollView>
      <VideoPlayerModal video={activeVideo} closeLabel={copy.videoCloseLabel} onClose={onCloseVideo} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: EDUCATION_CONTENT_PADDING_H,
    paddingTop: GLOBAL_LANGUAGE_SWITCH_CLEARANCE,
    paddingBottom: 36,
  },
  header: {
    paddingTop: 6,
    paddingBottom: 22,
    gap: 8,
  },
  pageTitle: {
    fontSize: 34,
    fontWeight: '700',
    color: educationTheme.titleColor,
    letterSpacing: -1,
  },
  pageSubtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: educationTheme.bodyColor,
  },
  section: {
    paddingTop: 26,
    paddingBottom: 22,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
    gap: 4,
  },
  sectionStepLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: '#94a3b8',
    marginBottom: 2,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: educationTheme.titleColor,
  },
  sectionSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: educationTheme.bodyColor,
    marginTop: 2,
  },
  sectionBody: {
    gap: 12,
    marginTop: 14,
  },
  bodyText: {
    fontSize: 15,
    lineHeight: 23,
    color: '#334155',
  },
  aqiTable: {
    marginHorizontal: -EDUCATION_CONTENT_PADDING_H,
  },
  tableRow: {
    position: 'relative',
  },
  rowPressable: {
    width: '100%',
  },
  rowPressed: {
    opacity: 0.94,
  },
  rowClip: {
    overflow: 'hidden',
    backgroundColor: '#ffffff',
  },
  colorPanel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
    zIndex: 1,
    justifyContent: 'center',
  },
  labelInset: {
    width: '100%',
  },
  rangeWrap: {
    width: '100%',
    overflow: 'hidden',
  },
  sheet: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: LEFT_COL_WIDTH,
    right: 0,
    backgroundColor: '#ffffff',
    zIndex: 2,
  },
  chevron: {
    position: 'absolute',
    top: (COLLAPSED_BAR_HEIGHT - 18) / 2,
    right: 16,
    zIndex: 3,
    width: 18,
    height: 18,
  },
  chevronOnSheet: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  measureHost: {
    position: 'absolute',
    opacity: 0,
    left: 0,
    right: 0,
    zIndex: -1,
  },
  measureRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  measureLeft: {
    width: LEFT_COL_WIDTH,
    justifyContent: 'center',
    paddingHorizontal: EXPANDED_LABEL_GUTTER,
    paddingVertical: 12,
  },
  levelLabel: {
    width: '100%',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.1,
    lineHeight: 20,
    textAlign: 'center',
    includeFontPadding: false,
  },
  levelRange: {
    width: '100%',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.2,
    marginTop: 4,
    lineHeight: 14,
    textAlign: 'center',
    includeFontPadding: false,
  },
  levelRight: {
    paddingTop: 12,
    paddingBottom: 14,
    paddingLeft: 14,
    paddingRight: 40,
    gap: 4,
  },
  measureRight: {
    flex: 1,
    paddingTop: 12,
    paddingBottom: 14,
    paddingLeft: 14,
    paddingRight: 40,
    gap: 4,
  },
  adviceLine: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 19,
  },
  sensitiveSection: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: educationTheme.cardBorderColor,
  },
  sensitiveTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: '#64748b',
    marginBottom: 4,
  },
  sensitiveItem: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 19,
    marginBottom: 2,
  },
  actionWrap: {
    marginTop: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  actionTag: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#cbd5e1',
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#ffffff',
  },
  actionTagText: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.15,
    color: '#334155',
  },
  videoList: {
    marginTop: 2,
  },
  videoRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
    paddingVertical: 14,
  },
  videoRowPressable: {
    paddingVertical: 0,
  },
  videoRowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  videoThumbnail: {
    width: 112,
    height: 63,
    backgroundColor: '#0f172a',
  },
  videoRowText: {
    flex: 1,
    gap: 3,
  },
  videoTitle: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: educationTheme.titleColor,
  },
  videoHint: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.2,
    color: educationTheme.mutedColor,
  },
  videoModalRoot: {
    flex: 1,
    justifyContent: 'center',
  },
  videoModalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
  },
  videoModalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    overflow: 'hidden',
  },
  videoModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 10,
  },
  videoModalTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: educationTheme.titleColor,
  },
  videoModalClose: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoModalPlayer: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  videoPlayer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  pageFooter: {
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e2e8f0',
    paddingTop: 20,
    paddingBottom: 4,
    gap: 4,
  },
  pageFooterLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  pageFooterLink: {
    fontSize: 11,
    fontWeight: '500',
    color: educationTheme.subduedCaptionColor,
    textDecorationLine: 'underline',
  },
  pageFooterSeparator: {
    fontSize: 11,
    fontWeight: '500',
    color: educationTheme.subduedCaptionColor,
  },
  pageFooterCopyright: {
    fontSize: 10.5,
    fontWeight: '500',
    color: educationTheme.subduedCaptionColor,
    textAlign: 'center',
  },
});
