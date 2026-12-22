import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertBaselineNotInflated,
  runLintRatchet,
  runLintRatchetOnTexts,
  validateBaselineDocument
} from './lint-ratchet.mjs';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '..');

async function runTests() {
  // 1. New file with `any` is blocked
  const anyRes = await runLintRatchetOnTexts({
    repoRoot,
    baselineFilesOverride: {},
    textEntries: [
      {
        filePath: 'src/app/shared/utils/new-bad.util.ts',
        code: 'export function parse(v: any): any { return v; }\n'
      }
    ]
  });
  assert.equal(anyRes.ok, false, 'Expected new file with `any` to fail');
  assert.equal(anyRes.ratchetRegressions[0]?.ruleId, '@typescript-eslint/no-explicit-any');
  assert.equal(anyRes.ratchetRegressions[0]?.actual, 2);

  // 2. Inline `template:` and `'template':` are blocked in Angular components
  const inlineTemplateRes = await runLintRatchetOnTexts({
    repoRoot,
    baselineFilesOverride: {},
    textEntries: [
      {
        filePath: 'src/app/shared/components/bad-inline/bad-inline.component.ts',
        code: [
          "import { ChangeDetectionStrategy, Component } from '@angular/core';",
          '@Component({',
          "  selector: 'app-bad-inline',",
          '  standalone: true,',
          "  template: '<div>bad</div>',",
          '  changeDetection: ChangeDetectionStrategy.OnPush',
          '})',
          'export class BadInlineComponent {}'
        ].join('\n')
      }
    ]
  });
  assert.equal(inlineTemplateRes.ok, false, 'Expected inline template to be blocked');
  assert.equal(inlineTemplateRes.ratchetRegressions[0]?.ruleId, 'no-restricted-syntax');

  // 3. Inline `styles:` is blocked in Angular components
  const inlineStylesRes = await runLintRatchetOnTexts({
    repoRoot,
    baselineFilesOverride: {},
    textEntries: [
      {
        filePath: 'src/app/shared/components/bad-styles/bad-styles.component.ts',
        code: [
          "import { ChangeDetectionStrategy, Component } from '@angular/core';",
          '@Component({',
          "  selector: 'app-bad-styles',",
          '  standalone: true,',
          "  templateUrl: './bad-styles.component.html',",
          "  styles: ['.x { color: red; }'],",
          '  changeDetection: ChangeDetectionStrategy.OnPush',
          '})',
          'export class BadStylesComponent {}'
        ].join('\n')
      }
    ]
  });
  assert.equal(inlineStylesRes.ok, false, 'Expected inline styles to be blocked');
  assert.equal(inlineStylesRes.ratchetRegressions[0]?.ruleId, 'no-restricted-syntax');

  // 4. Direct HttpClient import in Angular components is blocked
  const httpComponentRes = await runLintRatchetOnTexts({
    repoRoot,
    baselineFilesOverride: {},
    textEntries: [
      {
        filePath: 'src/app/shared/components/bad-http/bad-http.component.ts',
        code: [
          "import { ChangeDetectionStrategy, Component, inject } from '@angular/core';",
          "import { HttpClient } from '@angular/common/http';",
          '@Component({',
          "  selector: 'app-bad-http',",
          '  standalone: true,',
          "  templateUrl: './bad-http.component.html',",
          "  styleUrl: './bad-http.component.scss',",
          '  changeDetection: ChangeDetectionStrategy.OnPush',
          '})',
          'export class BadHttpComponent {',
          '  readonly http = inject(HttpClient);',
          '}'
        ].join('\n')
      }
    ]
  });
  assert.equal(httpComponentRes.ok, false, 'Expected HttpClient in component to be blocked');
  assert.equal(httpComponentRes.ratchetRegressions[0]?.ruleId, 'no-restricted-imports');

  // 5. Namespace bypass `inject(ngHttp.HttpClient)` in component is also blocked
  const httpNamespaceRes = await runLintRatchetOnTexts({
    repoRoot,
    baselineFilesOverride: {},
    textEntries: [
      {
        filePath: 'src/app/shared/components/bad-http-ns/bad-http-ns.component.ts',
        code: [
          "import { ChangeDetectionStrategy, Component, inject } from '@angular/core';",
          "import * as ngHttp from '@angular/common/http';",
          '@Component({',
          "  selector: 'app-bad-http-ns',",
          '  standalone: true,',
          "  templateUrl: './bad-http-ns.component.html',",
          "  styleUrl: './bad-http-ns.component.scss',",
          '  changeDetection: ChangeDetectionStrategy.OnPush',
          '})',
          'export class BadHttpNsComponent {',
          '  readonly http = inject(ngHttp.HttpClient);',
          '}'
        ].join('\n')
      }
    ]
  });
  assert.equal(httpNamespaceRes.ok, false, 'Expected namespace HttpClient bypass to be blocked');
  assert.equal(
    httpNamespaceRes.ratchetRegressions.some((r) => r.ruleId === 'no-restricted-syntax'),
    true,
    'Expected AST selector to catch inject(ngHttp.HttpClient)'
  );

  // 6. HttpClient in @Injectable() service is ALLOWED
  const httpServiceRes = await runLintRatchetOnTexts({
    repoRoot,
    baselineFilesOverride: {},
    textEntries: [
      {
        filePath: 'src/app/core/services/clean-api.service.ts',
        code: [
          "import { Injectable, inject } from '@angular/core';",
          "import { HttpClient } from '@angular/common/http';",
          "@Injectable({ providedIn: 'root' })",
          'export class CleanApiService {',
          '  private readonly http = inject(HttpClient);',
          '  ping() { return this.http.get<string>("/api/v1/health"); }',
          '}'
        ].join('\n')
      }
    ]
  });
  assert.equal(httpServiceRes.ok, true, 'Expected HttpClient inside @Injectable service to pass');

  // 7. Opting out of OnPush (ChangeDetectionStrategy.Default) is HARD-BLOCKED (not baselinable)
  const noOnPushRes = await runLintRatchetOnTexts({
    repoRoot,
    baselineFilesOverride: {},
    textEntries: [
      {
        filePath: 'src/app/shared/components/no-onpush/no-onpush.component.ts',
        code: [
          "import { ChangeDetectionStrategy, Component } from '@angular/core';",
          '@Component({',
          "  selector: 'app-no-onpush',",
          '  standalone: true,',
          "  templateUrl: './no-onpush.component.html',",
          "  styleUrl: './no-onpush.component.scss',",
          '  changeDetection: ChangeDetectionStrategy.Default',
          '})',
          'export class NoOnPushComponent {}'
        ].join('\n')
      }
    ]
  });
  assert.equal(noOnPushRes.ok, false, 'Expected opting out of OnPush to fail');
  assert.equal(
    noOnPushRes.hardFailures[0]?.ruleId,
    '@angular-eslint/prefer-on-push-component-change-detection'
  );

  // 8. Legacy *ngIf / *ngFor in HTML templates is HARD-BLOCKED
  const legacyHtmlRes = await runLintRatchetOnTexts({
    repoRoot,
    baselineFilesOverride: {},
    textEntries: [
      {
        filePath: 'src/app/shared/components/bad/bad.component.html',
        code: '<div *ngIf="ready"><span *ngFor="let item of items">{{ item }}</span></div>\n'
      }
    ]
  });
  assert.equal(legacyHtmlRes.ok, false, 'Expected legacy *ngIf/*ngFor template to fail');
  assert.equal(legacyHtmlRes.hardFailures.length, 2);
  assert.equal(legacyHtmlRes.hardFailures[0]?.ruleId, '@angular-eslint/template/prefer-control-flow');

  // 9. Modern @if/@for HTML template passes
  const modernHtmlRes = await runLintRatchetOnTexts({
    repoRoot,
    baselineFilesOverride: {},
    textEntries: [
      {
        filePath: 'src/app/shared/components/good/good.component.html',
        code: '@if (ready()) { @for (item of items(); track item) { <span>{{ item }}</span> } }\n'
      }
    ]
  });
  assert.equal(modernHtmlRes.ok, true, 'Expected modern control-flow template to pass');

  // 10. Clean 4-file Angular 21+ component passes
  const cleanComponentRes = await runLintRatchetOnTexts({
    repoRoot,
    baselineFilesOverride: {},
    textEntries: [
      {
        filePath: 'src/app/shared/components/good/good.component.ts',
        code: [
          "import { ChangeDetectionStrategy, Component, signal } from '@angular/core';",
          '@Component({',
          "  selector: 'app-good',",
          '  standalone: true,',
          "  templateUrl: './good.component.html',",
          "  styleUrl: './good.component.scss',",
          '  changeDetection: ChangeDetectionStrategy.OnPush',
          '})',
          'export class GoodComponent {',
          '  readonly ready = signal<boolean>(true);',
          '}'
        ].join('\n')
      }
    ]
  });
  assert.equal(cleanComponentRes.ok, true, 'Expected compliant Angular component to pass');

  // 11. Baseline tamper protection
  const prev = { 'src/app/foo.ts': { '@typescript-eslint/no-explicit-any': 2 } };
  assert.ok(
    assertBaselineNotInflated(prev, {
      'src/app/foo.ts': { '@typescript-eslint/no-explicit-any': 3 }
    }).length > 0,
    'Expected inflated baseline to be rejected'
  );
  assert.ok(
    assertBaselineNotInflated(prev, {
      'src/app/foo.ts': { '@angular-eslint/template/prefer-control-flow': 1 }
    }).length > 0,
    'Expected non-baselinable rule to be rejected'
  );
  assert.equal(
    assertBaselineNotInflated(prev, {
      'src/app/foo.ts': { '@typescript-eslint/no-explicit-any': 1 }
    }).length,
    0,
    'Expected debt reduction to be accepted'
  );

  // 12. Bypass resistance: namespace @ngCore.Component, non-.component.ts @Component with HttpClient,
  // non-.component.html under src/app/, eslint-disable comments, partial --ratchet-down guard, and baseline validation
  const bypassRes = await runLintRatchetOnTexts({
    repoRoot,
    baselineFilesOverride: {},
    textEntries: [
      {
        filePath: 'src/app/shared/components/ns/ns.component.ts',
        code: [
          "import * as ngCore from '@angular/core';",
          "@ngCore.Component({ selector: 'app-ns', standalone: true, template: '<p>bad</p>', changeDetection: ngCore.ChangeDetectionStrategy.OnPush })",
          'export class NsComponent {}'
        ].join('\n')
      },
      {
        filePath: 'src/app/features/bad/bad.page.ts',
        code: [
          "import { ChangeDetectionStrategy, Component, inject } from '@angular/core';",
          "import { HttpClient } from '@angular/common/http';",
          "@Component({ selector: 'app-bad-page', standalone: true, templateUrl: './bad.page.html', changeDetection: ChangeDetectionStrategy.OnPush })",
          'export class BadPage { readonly http = inject(HttpClient); }'
        ].join('\n')
      },
      {
        filePath: 'src/app/shared/utils/disable-bypass.util.ts',
        code: '// eslint-disable-next-line @typescript-eslint/no-explicit-any\nexport const x: any = 1;\n'
      },
      {
        filePath: 'src/app/shared/bad-template.html',
        code: '<!-- eslint-disable @angular-eslint/template/prefer-control-flow -->\n<div *ngIf="ok">hi</div>\n'
      }
    ]
  });
  assert.equal(bypassRes.ok, false, 'Expected all frontend bypass attempts to fail');
  assert.equal(bypassRes.ratchetRegressions.length, 3, 'Expected 3 TS bypasses (ns inline template, non-.component.ts HttpClient, eslint-disable any)');
  assert.equal(bypassRes.hardFailures.length, 1, 'Expected src/app/*.html *ngIf + eslint-disable bypass to hard-fail');

  await assert.rejects(
    () =>
      runLintRatchet({
        repoRoot,
        targets: ['src/app/app.component.ts'],
        ratchetDown: true
      }),
    /partial target/i,
    'Expected --ratchet-down to refuse partial targets'
  );
  assert.throws(
    () => validateBaselineDocument({ version: 1, files: null }),
    /files/i,
    'Expected validateBaselineDocument to reject null files'
  );

  // 13. Boy Scout cleanup & Husky hook integrity checks
  const pkg = JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies?.['@jsverse/transloco'], undefined, '@jsverse/transloco must be removed');
  assert.equal(pkg.devDependencies?.['@jsverse/transloco'], undefined, '@jsverse/transloco must not be in devDependencies');
  assert.equal(pkg.dependencies?.['@types/cropperjs'], undefined, '@types/cropperjs must not be in dependencies');
  assert.ok(pkg.devDependencies?.['@types/cropperjs'], '@types/cropperjs must be in devDependencies');
  assert.equal(pkg.devDependencies?.['@eslint/js'], undefined, 'Unused @eslint/js must not be installed');
  assert.equal(
    existsSync(path.join(repoRoot, 'src', 'assets', 'i18n')),
    false,
    'Dead src/assets/i18n directory must be removed'
  );

  const hookPath = path.join(repoRoot, '.husky', 'pre-commit');
  assert.equal(existsSync(hookPath), true, 'Expected .husky/pre-commit to exist');
  const hookBuf = readFileSync(hookPath);
  assert.equal(hookBuf.includes(13), false, 'Expected .husky/pre-commit to use LF line endings');
  assert.ok(hookBuf.toString('utf8').includes('npm run precommit'));

  const baselinePath = path.join(repoRoot, 'eslint-baseline.json');
  assert.equal(existsSync(baselinePath), true, 'Expected eslint-baseline.json to exist');

  console.log('PASS: governance-gates.test.mjs (13/13 assertions verified)');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
