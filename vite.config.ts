import path from 'path';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

/**
 * Vite configuration for building the 'next-expose' library with multiple entry points.
 * @see https://vitejs.dev/guide/build.html#library-mode
 */
export default defineConfig({
  /**
   * Defines path aliases for cleaner imports within the library.
   */
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  /**
   * Configuration for the library build process.
   */
  build: {
    /**
     * Instructs Vite to build the project in library mode.
     */
    lib: {
      /**
       * The entry points for the library build. Each key represents an output chunk name,
       * and the value is the path to the source entry file.
       */
      entry: {
        main: path.resolve(__dirname, 'src/main.ts'),
        errors: path.resolve(__dirname, 'src/errors.ts'),
        responses: path.resolve(__dirname, 'src/responses.ts'),
        middlewares: path.resolve(__dirname, 'src/middlewares.ts'),
      },
      /**
       * The name of the library for UMD builds.
       */
      name: 'next-expose',
      /**
       * Generates filenames for each chunk and format.
       * e.g., 'main.es.js', 'errors.cjs.js'
       * @param format - The output format ('es' or 'cjs').
       * @param entryName - The key from the `entry` object (e.g., 'main', 'errors').
       * @returns The compiled filename.
       */
      fileName: (format, entryName) => `${entryName}.${format}.js`,
    },
    /**
     * Defines external dependencies that should not be bundled.
     */
    rollupOptions: {
      external: ['next'],
      output: {
        globals: {
          next: 'Next',
        },
      },
    },
  },
  /**
   * Plugins to enhance Vite's functionality.
   */
  plugins: [
    /**
     * `vite-plugin-dts` generates TypeScript declaration files (`.d.ts`) for each entry point.
     */
    dts({
      insertTypesEntry: true,
    }),
  ],
});
