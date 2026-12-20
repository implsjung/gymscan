/**
 * 계기판 촬영 및 앨범 선택 화면이다.
 * 카메라 접근 권한과 프리뷰 ROI를 관리하고 선택된 이미지에서 OCR 초안을 생성하여 검토 화면에 전달한다.
 */

import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { preprocessDashboardImage } from '@/ocr/image-preprocessor';
import { recognizeImage } from '@/ocr/recognize-image';
import { DEFAULT_DASHBOARD_ROI } from '@/ocr/roi-math';
import { parseWorkoutOcrBlocks } from '@/ocr/workout-parser';
import { applyOcrCorrections } from '@/ocr/correction-learning';
import type { ParsedWorkoutDraft } from '@/types/workout';

interface WorkoutCameraProps {
  onCancel: () => void;
  onManualEntry: () => void;
  onRecognized: (
    draft: ParsedWorkoutDraft,
    imageUri: string,
    capturedAt: string
  ) => void;
}

const ZOOM_PRESETS = [
  { label: '1x', value: 0 },
  { label: '1.5x', value: 0.12 },
  { label: '2x', value: 0.25 },
] as const;

/**
 * 촬영 또는 OCR 실패 시 사용자에게 표시할 안내 메시지를 생성한다.
 */
function getErrorMessage(error: unknown): string {
  if (!(error instanceof Error)) {
    return '촬영 또는 OCR 처리 중 알 수 없는 오류가 발생했습니다.';
  }
  if (error.message.includes("doesn't seem to be linked")) {
    return 'OCR 네이티브 모듈이 앱에 포함되지 않았습니다. Expo Go 대신 개발 빌드를 설치해 주세요.';
  }
  return `계기판에서 텍스트를 읽지 못했습니다. 빛 반사를 피해 다시 촬영해 주세요. (${error.message})`;
}

/**
 * 운동기구 LED/LCD 계기판 촬영, ROI 크롭, 앨범 이미지 선택 및 온디바이스 OCR을 수행하는 카메라 화면이다.
 */
export function WorkoutCamera({
  onCancel,
  onManualEntry,
  onRecognized,
}: WorkoutCameraProps) {
  const cameraRef = useRef<CameraView | null>(null);
  // 상태 갱신이 화면에 반영되기 전에도 촬영과 앨범 선택이 동시에 실행되지 않도록 잠근다.
  const processingRef = useRef(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [zoom, setZoom] = useState<number>(0);
  const [previewSize, setPreviewSize] = useState({ width: 0, height: 0 });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  /** 카메라 프리뷰 영역의 실제 레이아웃 크기를 기록한다. */
  const handlePreviewLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setPreviewSize((current) => current.width === width && current.height === height ? current : { width, height });
  };

  /** 이미지를 ROI 기준으로 전처리한 뒤 ML Kit OCR과 운동 파서를 실행한다. */
  const runOcrPipeline = async (
    uri: string,
    imageWidth: number,
    imageHeight: number,
    useRoiCrop: boolean
  ) => {
    const capturedAt = new Date().toISOString();
    const processedUri = await preprocessDashboardImage({
      uri,
      imageWidth,
      imageHeight,
      previewWidth: useRoiCrop ? previewSize.width : undefined,
      previewHeight: useRoiCrop ? previewSize.height : undefined,
      roi: useRoiCrop ? DEFAULT_DASHBOARD_ROI : undefined,
    }).catch(() => uri);

    const read = async (imageUri: string) => parseWorkoutOcrBlocks(await recognizeImage(imageUri));
    const score = (draft: ParsedWorkoutDraft) => Object.values(draft.metrics).filter((value) => value !== null).length * 2 - draft.lowConfidenceFields.length;
    let recognizedUri = processedUri;
    let draft: ParsedWorkoutDraft;
    try {
      draft = await read(processedUri);
    } catch (error) {
      if (processedUri === uri) throw error;
      draft = await read(uri);
      recognizedUri = uri;
    }
    if (recognizedUri !== uri && draft.lowConfidenceFields.length > 0) {
      try {
        const original = await read(uri);
        if (score(original) > score(draft)) {
          draft = original;
          recognizedUri = uri;
        }
      } catch { /* 원본 재인식이 실패해도 최초 인식 결과를 유지한다. */ }
    }
    if (!draft.rawOcrText) {
      throw new Error('계기판의 텍스트를 찾지 못했습니다.');
    }

    onRecognized(await applyOcrCorrections(draft).catch(() => draft), recognizedUri, capturedAt);
  };

  /** 현재 카메라 화면을 고화질로 촬영해 계기판 OCR 파이프라인을 실행한다. */
  const handleCapture = async () => {
    if (!cameraRef.current || !isCameraReady || processingRef.current) return;
    processingRef.current = true;

    setErrorMessage(null);
    setIsProcessing(true);
    try {
      const picture = await cameraRef.current.takePictureAsync({
        quality: 1,
        // 운동기구 계기판 촬영 시 주변 소음을 줄이기 위해 카메라 셔터음을 비활성화한다.
        shutterSound: false,
      });
      if (!picture?.uri) {
        throw new Error('촬영 이미지 URI를 받지 못했습니다.');
      }

      await runOcrPipeline(
        picture.uri,
        picture.width,
        picture.height,
        previewSize.width > 0 && previewSize.height > 0
      );
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      processingRef.current = false;
      setIsProcessing(false);
    }
  };

  /** 기기 앨범에서 계기판 사진을 선택해 OCR 파이프라인을 실행한다. */
  const handlePickFromGallery = async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    setErrorMessage(null);
    setIsProcessing(true);

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 1,
        allowsEditing: true,
      });
      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      const asset = result.assets[0];
      await runOcrPipeline(asset.uri, asset.width, asset.height, false);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      processingRef.current = false;
      setIsProcessing(false);
    }
  };

  /** 사용자에게 카메라 접근 권한을 요청한다. */
  const handlePermissionRequest = async () => {
    try {
      await requestPermission();
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    }
  };

  if (Platform.OS === 'web') {
    return (
      <SafeAreaView style={styles.permissionContainer}>
        <Text style={styles.title}>기기 카메라 OCR</Text>
        <Text style={styles.message}>
          카메라 OCR은 ML Kit 네이티브 모듈이 필요한 Android/iOS 개발 빌드에서
          사용할 수 있습니다.
        </Text>
        <Pressable style={styles.secondaryButton} onPress={onManualEntry}>
          <Text style={styles.secondaryButtonText}>직접 입력</Text>
        </Pressable>
        <Pressable style={styles.textButton} onPress={onCancel}>
          <Text style={styles.textButtonText}>돌아가기</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (!permission) {
    return (
      <SafeAreaView style={styles.permissionContainer}>
        <ActivityIndicator color="#38BDF8" />
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.permissionContainer}>
        <Text style={styles.title}>카메라 권한이 필요합니다</Text>
        <Text style={styles.message}>
          운동기구 계기판을 촬영하고 기기에서 OCR을 실행하려면 카메라 접근을
          허용해 주세요.
        </Text>
        {errorMessage ? (
          <Text style={styles.errorText}>{errorMessage}</Text>
        ) : null}
        {permission.canAskAgain ? (
          <Pressable
            style={styles.captureButton}
            onPress={() => void handlePermissionRequest()}
          >
            <Text style={styles.captureButtonText}>카메라 권한 허용</Text>
          </Pressable>
        ) : (
          <Text style={styles.errorText}>
            권한이 거부되었습니다. 기기 설정에서 카메라 권한을 허용해 주세요.
          </Text>
        )}
        <Pressable style={styles.textButton} onPress={onCancel}>
          <Text style={styles.textButtonText}>취소</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const roiStyle = {
    left: `${DEFAULT_DASHBOARD_ROI.x * 100}%` as const,
    top: `${DEFAULT_DASHBOARD_ROI.y * 100}%` as const,
    width: `${DEFAULT_DASHBOARD_ROI.width * 100}%` as const,
    height: `${DEFAULT_DASHBOARD_ROI.height * 100}%` as const,
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={onCancel} disabled={isProcessing}>
          <Text style={styles.headerActionText}>취소</Text>
        </Pressable>
        <Text style={styles.headerTitle}>계기판 촬영</Text>
        <Pressable
          onPress={() => setTorchEnabled((prev) => !prev)}
          disabled={isProcessing}
        >
          <Text
            style={[
              styles.headerActionText,
              torchEnabled && styles.headerActionActive,
            ]}
          >
            {torchEnabled ? '조명 ON' : '조명 OFF'}
          </Text>
        </Pressable>
      </View>

      <Text style={styles.hint}>
        LED 계기판을 사각형 안에 맞추고, 형광등 반사가 없는 각도에서 촬영하세요.
      </Text>

      <View style={styles.cameraWrapper} onLayout={handlePreviewLayout}>
        <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing="back"
          flash="off"
          enableTorch={torchEnabled}
          zoom={zoom}
          onCameraReady={() => setIsCameraReady(true)}
          onMountError={(error) => setErrorMessage(error.message)}
        />

        {/* 계기판 정렬용 ROI 가이드 오버레이 */}
        <View style={styles.overlayLayer} pointerEvents="none">
          <View style={[styles.roiBox, roiStyle]}>
            <View style={[styles.corner, styles.cornerTL]} />
            <View style={[styles.corner, styles.cornerTR]} />
            <View style={[styles.corner, styles.cornerBL]} />
            <View style={[styles.corner, styles.cornerBR]} />
            <Text style={styles.roiLabel}>계기판 영역 (LED/LCD)</Text>
          </View>
        </View>

        {/* LED 반사 회피 및 원거리 촬영용 줌 프리셋 */}
        <View style={styles.zoomBar}>
          {ZOOM_PRESETS.map((preset) => {
            const active = zoom === preset.value;
            return (
              <Pressable
                key={preset.label}
                style={[styles.zoomChip, active && styles.zoomChipActive]}
                onPress={() => setZoom(preset.value)}
                disabled={isProcessing}
              >
                <Text
                  style={[
                    styles.zoomChipText,
                    active && styles.zoomChipTextActive,
                  ]}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {isProcessing ? (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Text style={styles.loadingText}>LED 계기판 인식 중...</Text>
          </View>
        ) : null}
      </View>

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

      <View style={styles.controls}>
        <Pressable
          style={[
            styles.captureButton,
            (!isCameraReady || isProcessing) && styles.disabledButton,
          ]}
          onPress={() => void handleCapture()}
          disabled={!isCameraReady || isProcessing}
        >
          <Text style={styles.captureButtonText}>촬영 후 인식</Text>
        </Pressable>

        <View style={styles.secondaryRow}>
          <Pressable
            style={[styles.secondaryButton, styles.flexButton]}
            onPress={() => void handlePickFromGallery()}
            disabled={isProcessing}
          >
            <Text style={styles.secondaryButtonText}>앨범에서 선택</Text>
          </Pressable>
          <Pressable
            style={[styles.secondaryButton, styles.flexButton]}
            onPress={onManualEntry}
            disabled={isProcessing}
          >
            <Text style={styles.secondaryButtonText}>직접 입력</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
  },
  permissionContainer: {
    flex: 1,
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  headerActionText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#94A3B8',
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  headerActionActive: {
    color: '#FACC15',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  hint: {
    fontSize: 13,
    color: '#CBD5E1',
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    color: '#CBD5E1',
    textAlign: 'center',
    lineHeight: 20,
  },
  cameraWrapper: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#020617',
    position: 'relative',
  },
  camera: {
    flex: 1,
  },
  overlayLayer: {
    ...StyleSheet.absoluteFill,
  },
  roiBox: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.75)',
    borderRadius: 12,
    backgroundColor: 'rgba(56, 189, 248, 0.06)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: 8,
  },
  roiLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#E0F2FE',
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  corner: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderColor: '#38BDF8',
  },
  cornerTL: {
    top: -1,
    left: -1,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 12,
  },
  cornerTR: {
    top: -1,
    right: -1,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 12,
  },
  cornerBL: {
    bottom: -1,
    left: -1,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 12,
  },
  cornerBR: {
    bottom: -1,
    right: -1,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 12,
  },
  zoomBar: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  zoomChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  zoomChipActive: {
    backgroundColor: '#38BDF8',
  },
  zoomChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#CBD5E1',
  },
  zoomChipTextActive: {
    color: '#0F172A',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  controls: {
    gap: 10,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 10,
  },
  flexButton: {
    flex: 1,
  },
  captureButton: {
    height: 50,
    borderRadius: 12,
    backgroundColor: '#0284C7',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  disabledButton: {
    opacity: 0.5,
  },
  captureButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryButton: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#475569',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  secondaryButtonText: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
  },
  textButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  textButtonText: {
    color: '#38BDF8',
    fontSize: 15,
    fontWeight: '600',
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
    textAlign: 'center',
  },
});
