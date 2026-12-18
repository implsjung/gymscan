/**
 * 웹에서 지원하지 않는 네이티브 알림 API의 호환 모듈이다.
 * 앱 공통 코드가 플랫폼을 구분하지 않고 동일한 진입점을 사용하도록 한다.
 */

export async function configureReminder(_enabled: boolean, _time: string, _previousId: string | null): Promise<string | null> {
  throw new Error('운동 알림은 Android 및 iOS 앱에서 지원합니다.');
}
export async function notifyGoalAchievement(): Promise<void> { }
export function initializeNotifications(): void { }
