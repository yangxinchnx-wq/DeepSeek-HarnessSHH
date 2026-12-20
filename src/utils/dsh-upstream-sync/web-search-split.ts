import fs from 'node:fs';
import path from 'node:path';
import { WEB_SEARCH_LOCALES, WEB_TYPERT_HOST_JS, WEB_TYPERT_REMOTE_CLIENT_JS } from './templates.ts';
import type { UpstreamSyncContext } from './context.ts';

export function applyWebSearchSplit(ctx: UpstreamSyncContext): void {
  const { assetsDir, nmScopeDir, installedDshVersion, isDsh030Plus } = ctx;

  // =========================================================================
  // 1. Web Search & Fetch Settings Split (#7565)
  // =========================================================================
  const dshBasePatchPath = path.join(nmScopeDir, 'dsh-base/cordis.patch.yml');
  if (fs.existsSync(dshBasePatchPath)) {
    const raw = fs.readFileSync(dshBasePatchPath, 'utf8');
    if (raw.includes('searchProvider: deepseek-official')) {
      fs.writeFileSync(
        dshBasePatchPath,
        raw.replace('searchProvider: deepseek-official', 'searchProvider: deepseek-search-api'),
        'utf8',
      );
    }
  }

  const dshWebDir = path.join(nmScopeDir, 'dsh-web');
  const dshWebIndexPath = path.join(dshWebDir, 'lib/index.js');
  const dshWebAssetPath = path.join(assetsDir, 'dsh-web-index.js');
  if (!isDsh030Plus && fs.existsSync(dshWebDir) && fs.existsSync(dshWebAssetPath)) {
    const existingWebCode = fs.existsSync(dshWebIndexPath)
      ? fs.readFileSync(dshWebIndexPath, 'utf8')
      : '';
    if (!existingWebCode.includes('listProviders')) {
      fs.copyFileSync(dshWebAssetPath, dshWebIndexPath);
      fs.writeFileSync(path.join(dshWebDir, 'lib/typert.host.js'), WEB_TYPERT_HOST_JS, 'utf8');
      fs.writeFileSync(
        path.join(dshWebDir, 'lib/typert.remote-client.js'),
        WEB_TYPERT_REMOTE_CLIENT_JS,
        'utf8',
      );
      const pkgPath = path.join(dshWebDir, 'package.json');
      if (fs.existsSync(pkgPath)) {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        pkg.exports = {
          ...pkg.exports,
          '.': {
            types: './lib/types/index.d.ts',
            default: './lib/index.js',
          },
          './typert': {
            default: './lib/typert.host.js',
          },
          './remote': {
            default: './lib/typert.remote-client.js',
          },
        };
        if (!pkg.dependencies?.['@deepseek-ai/dsh-typert']) {
          pkg.dependencies = {
            ...pkg.dependencies,
            '@deepseek-ai/dsh-typert': installedDshVersion,
          };
        }
        fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      }
    }
  }

  // Patch localized provider descriptions on web provider packages
  const webDeepSeekApiIndex = path.join(nmScopeDir, 'dsh-web-deepseek-api/lib/index.js');
  if (fs.existsSync(webDeepSeekApiIndex)) {
    let code = fs.readFileSync(webDeepSeekApiIndex, 'utf8');
    if (!code.includes('SEARCH_PROVIDER_DESCRIPTION')) {
      const descDecls = `const SEARCH_PROVIDER_DESCRIPTION = {
\ten: "Search the web with DeepSeek Search API",
\tzh: "使用 DeepSeek 搜索 API 搜索网页",
\tja: "DeepSeek 検索 API でウェブを検索します",
\tes: "Buscar en la web con la API de búsqueda de DeepSeek",
\tfr: "Rechercher sur le Web avec l’API de recherche DeepSeek",
\tde: "Mit der DeepSeek-Such-API im Web suchen",
\tru: "Искать в интернете через API поиска DeepSeek",
\tpt: "Pesquisar na web com a API de pesquisa DeepSeek"
};
const FETCH_PROVIDER_DESCRIPTION = {
\ten: "Fetch and extract web pages with DeepSeek Fetch API",
\tzh: "使用 DeepSeek 网页读取 API 获取并提取网页内容",
\tja: "DeepSeek 取得 API でウェブページを取得して抽出します",
\tes: "Obtener y extraer páginas web con la API de obtención de DeepSeek",
\tfr: "Récupérer et extraire des pages Web avec l’API de récupération DeepSeek",
\tde: "Webseiten mit der DeepSeek-Abruf-API abrufen und extrahieren",
\tru: "Получать и извлекать веб-страницы через API загрузки DeepSeek",
\tpt: "Buscar e extrair páginas da web com a API de obtenção DeepSeek"
};
`;
      code = code.replace(
        'function apply(ctx, config) {',
        descDecls + 'function apply(ctx, config) {',
      );
      code = code.replace(
        'ctx.web.registerSearchProvider({\n\t\tid: searchApi.id,',
        'ctx.web.registerSearchProvider({\n\t\tid: searchApi.id,\n\t\tdescription: SEARCH_PROVIDER_DESCRIPTION,',
      );
      code = code.replace(
        'ctx.web.registerFetchProvider({\n\t\tid: fetchApi.id,',
        'ctx.web.registerFetchProvider({\n\t\tid: fetchApi.id,\n\t\tdescription: FETCH_PROVIDER_DESCRIPTION,',
      );
      fs.writeFileSync(webDeepSeekApiIndex, code, 'utf8');
    }
  }

  const webFetchHttpIndex = path.join(nmScopeDir, 'dsh-web-fetch-http/lib/index.js');
  if (fs.existsSync(webFetchHttpIndex)) {
    let code = fs.readFileSync(webFetchHttpIndex, 'utf8');
    if (!code.includes('LOCAL_FETCH_PROVIDER_DESCRIPTION')) {
      const descDecl = `const LOCAL_FETCH_PROVIDER_DESCRIPTION = {
\ten: "Fetch HTTP(S) URLs directly from this machine",
\tzh: "直接从本机请求 HTTP(S) 网页",
\tja: "このマシンから直接 HTTP(S) URL を取得します",
\tes: "Obtener URL HTTP(S) directamente desde este equipo",
\tfr: "Récupérer les URL HTTP(S) directement depuis cette machine",
\tde: "HTTP(S)-URLs direkt von diesem Gerät abrufen",
\tru: "Загружать URL-адреса HTTP(S) напрямую с этого компьютера",
\tpt: "Buscar URLs HTTP(S) diretamente desta máquina"
};
`;
      code = code.replace(
        'var HttpFetchProvider = class {',
        descDecl +
          'var HttpFetchProvider = class {\n\tdescription = LOCAL_FETCH_PROVIDER_DESCRIPTION;',
      );
      fs.writeFileSync(webFetchHttpIndex, code, 'utf8');
    }
  }

  const webSearchDeepSeekIndex = path.join(nmScopeDir, 'dsh-web-search-deepseek/lib/index.js');
  if (fs.existsSync(webSearchDeepSeekIndex)) {
    let code = fs.readFileSync(webSearchDeepSeekIndex, 'utf8');
    if (!code.includes('DEEPSEEK_PROVIDER_DESCRIPTION')) {
      const descDecl = `const DEEPSEEK_PROVIDER_DESCRIPTION = {
\ten: "Search the web via DeepSeek API with built-in search grounding",
\tzh: "通过带内置搜索能力的 DeepSeek API 搜索网页",
\tja: "検索グラウンディング内蔵の DeepSeek API でウェブを検索します",
\tes: "Buscar en la web mediante la API de DeepSeek con búsqueda integrada",
\tfr: "Rechercher sur le Web via l’API DeepSeek avec recherche intégrée",
\tde: "Mit der DeepSeek-API mit integrierter Websuche suchen",
\tru: "Искать в интернете через API DeepSeek со встроенным поиском",
\tpt: "Pesquisar na web via API DeepSeek com pesquisa integrada"
};
`;
      code = code.replace(
        'function apply(ctx, config) {',
        descDecl + 'function apply(ctx, config) {',
      );
      code = code.replace(
        'ctx.web.registerSearchProvider({\n\t\tid: provider.id,',
        'ctx.web.registerSearchProvider({\n\t\tid: provider.id,\n\t\tdescription: DEEPSEEK_PROVIDER_DESCRIPTION,',
      );
      fs.writeFileSync(webSearchDeepSeekIndex, code, 'utf8');
    }
  }

  const uiSettingsWebSearchDir = path.join(nmScopeDir, 'dsh-client-ui-settings-web-search');
  const uiSettingsWebSearchClient = path.join(uiSettingsWebSearchDir, 'lib/client.js');
  const uiSettingsWebSearchAsset = path.join(assetsDir, 'ui-settings-web-search-client.js');
  if (!isDsh030Plus && fs.existsSync(uiSettingsWebSearchDir) && fs.existsSync(uiSettingsWebSearchAsset)) {
    const existingWebSearchCode = fs.existsSync(uiSettingsWebSearchClient)
      ? fs.readFileSync(uiSettingsWebSearchClient, 'utf8')
      : '';
    if (!existingWebSearchCode.includes('fetchProvider')) {
      fs.copyFileSync(uiSettingsWebSearchAsset, uiSettingsWebSearchClient);
      const localeDir = path.join(uiSettingsWebSearchDir, 'locale');
      fs.mkdirSync(localeDir, { recursive: true });
      for (const [fileName, data] of Object.entries(WEB_SEARCH_LOCALES)) {
        fs.writeFileSync(path.join(localeDir, fileName), JSON.stringify(data, null, 2) + '\n', 'utf8');
      }
    }
  }
}
