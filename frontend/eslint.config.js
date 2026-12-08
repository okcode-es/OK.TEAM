import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'src/api/generated', 'playwright-report', 'test-results'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@supabase/supabase-js',
              message:
                'ADR-004: Only src/lib/supabase.ts may import @supabase/supabase-js (Auth JWT only; never query business tables or Storage directly).',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.type='MemberExpression'][callee.property.name='from'][callee.object.name=/supabase/i]",
          message:
            'ADR-004: Direct Supabase table queries from frontend are strictly forbidden. Route all data access through FastAPI.',
        },
        {
          selector:
            "MemberExpression[property.name='storage'][object.name=/supabase/i]",
          message:
            'ADR-004: Direct Supabase Storage access from frontend is strictly forbidden. Use FastAPI <= 60s signed URLs.',
        },
      ],
    },
  },
  {
    files: ['src/lib/supabase.ts'],
    rules: {
      'no-restricted-imports': 'off',
    },
  },
  {
    files: ['src/components/ui/**/*.{ts,tsx}'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
)
