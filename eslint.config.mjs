import tseslint from 'typescript-eslint';
import angular from 'angular-eslint';

const COMPONENT_DECORATOR =
  'Decorator:matches([expression.callee.name="Component"],[expression.callee.property.name="Component"])';

const INLINE_COMPONENT_SELECTORS = [
  {
    selector: `${COMPONENT_DECORATOR} > CallExpression > ObjectExpression > Property[key.name="template"]`,
    message:
      'Inline templates (`template:`) are strictly forbidden in Angular components (RULES.md 2.1). Use an external `templateUrl` file.'
  },
  {
    selector: `${COMPONENT_DECORATOR} > CallExpression > ObjectExpression > Property[key.value="template"]`,
    message:
      'Inline templates (`template:`) are strictly forbidden in Angular components (RULES.md 2.1). Use an external `templateUrl` file.'
  },
  {
    selector: `${COMPONENT_DECORATOR} > CallExpression > ObjectExpression > Property[key.name="styles"]`,
    message:
      'Inline styles (`styles:`) are strictly forbidden in Angular components (RULES.md 2.1). Use an external `styleUrl` file.'
  },
  {
    selector: `${COMPONENT_DECORATOR} > CallExpression > ObjectExpression > Property[key.value="styles"]`,
    message:
      'Inline styles (`styles:`) are strictly forbidden in Angular components (RULES.md 2.1). Use an external `styleUrl` file.'
  }
];

const NON_COMPONENT_FILE_HTTP_SELECTORS = [
  {
    selector: `ClassDeclaration:has(${COMPONENT_DECORATOR}) CallExpression[callee.name="inject"]:matches([arguments.0.name="HttpClient"],[arguments.0.property.name="HttpClient"],[arguments.0.property.value="HttpClient"])`,
    message:
      'Injecting HttpClient directly inside Angular components is forbidden (RULES.md 2.1). Delegate HTTP requests to a dedicated @Injectable() service.'
  },
  {
    selector: `ClassDeclaration:has(${COMPONENT_DECORATOR}) TSTypeReference:matches([typeName.name="HttpClient"],[typeName.right.name="HttpClient"])`,
    message:
      'Injecting HttpClient directly inside Angular components is forbidden (RULES.md 2.1). Delegate HTTP requests to a dedicated @Injectable() service.'
  }
];

export default tseslint.config(
  {
    ignores: ['dist/**', '.angular/**', 'node_modules/**', 'coverage/**']
  },
  {
    files: ['src/**/*.ts'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module'
      }
    },
    plugins: {
      '@typescript-eslint': tseslint.plugin,
      '@angular-eslint': angular.tsPlugin
    },
    linterOptions: {
      noInlineConfig: true
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-debugger': 'error',
      'no-var': 'error'
    }
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['src/**/*.spec.ts'],
    rules: {
      '@angular-eslint/prefer-on-push-component-change-detection': 'error',
      '@angular-eslint/prefer-standalone': 'error',
      'no-restricted-syntax': [
        'error',
        ...INLINE_COMPONENT_SELECTORS,
        ...NON_COMPONENT_FILE_HTTP_SELECTORS
      ]
    }
  },
  {
    files: ['src/**/*.component.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@angular/common/http',
              importNames: ['HttpClient'],
              message:
                'Injecting HttpClient directly inside Angular components is forbidden (RULES.md 2.1). Delegate HTTP requests to a dedicated @Injectable() service.'
            }
          ]
        }
      ],
      'no-restricted-syntax': [
        'error',
        ...INLINE_COMPONENT_SELECTORS,
        {
          selector:
            'CallExpression[callee.name="inject"]:matches([arguments.0.property.name="HttpClient"],[arguments.0.property.value="HttpClient"])',
          message:
            'Injecting HttpClient directly inside Angular components is forbidden (RULES.md 2.1). Delegate HTTP requests to a dedicated @Injectable() service.'
        }
      ]
    }
  },
  {
    files: ['src/app/**/*.html'],
    languageOptions: {
      parser: angular.templateParser
    },
    plugins: {
      '@angular-eslint/template': angular.templatePlugin
    },
    linterOptions: {
      noInlineConfig: true
    },
    rules: {
      '@angular-eslint/template/prefer-control-flow': 'error'
    }
  }
);
