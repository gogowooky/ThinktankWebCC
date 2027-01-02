export interface PsccBuildInfo {
  readonly repo: string;
  readonly branch: string;
  readonly updatedAt: string;
  readonly version: string;
  readonly copyright: string;
}

declare const __PSCC_BUILD_INFO__: PsccBuildInfo | undefined;

const FALLBACK_BUILD_INFO: PsccBuildInfo = {
  repo: 'gogowooky/ThinktankWebCC',
  branch: 'pscc/stageD-ai-cli-261225',
  updatedAt: '2027-01-01',
  version: '0.1.0',
  copyright: '© Thinktank',
};

export const PSCC_BUILD_INFO: PsccBuildInfo =
  typeof __PSCC_BUILD_INFO__ !== 'undefined' && __PSCC_BUILD_INFO__
    ? __PSCC_BUILD_INFO__
    : FALLBACK_BUILD_INFO;

export function formatCopyrightBarText(info: PsccBuildInfo = PSCC_BUILD_INFO): string {
  return `${info.repo} / ${info.branch} / ${info.updatedAt} / v${info.version} / ${info.copyright}`;
}
