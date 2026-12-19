# Generates extension/sidepanel.html (keeps the SVG icon markup in one place).
import os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
P = {
 'menu': '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
 'dash': '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
 'globe': '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
 'moon': '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
 'help': '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.9"/><path d="M12 17h.01"/>',
 'tour': '<path d="M4 4h10l-2 4 2 4H4z"/><path d="M4 4v17"/>',
 'up': '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5"/><path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15"/>',
 'check': '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
 'back': '<path d="m15 18-6-6 6-6"/>',
 'chev': '<path d="m9 18 6-6-6-6"/>',
 'ext': '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
 'pen': '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
 'spark': '<path d="M12 3.5 13.8 9a2 2 0 0 0 1.2 1.2l5.5 1.8-5.5 1.8a2 2 0 0 0-1.2 1.2L12 20.5 10.2 15A2 2 0 0 0 9 13.8L3.5 12 9 10.2A2 2 0 0 0 10.2 9z"/>',
 'brief': '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5.5A1.5 1.5 0 0 1 9.5 4h5A1.5 1.5 0 0 1 16 5.5V7M3 13h18"/>',
 'clip': '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
 'refresh': '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3.5V8h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20.5V16h-4.5"/>',
 'filter': '<path d="M4 6h16M7 12h10M10 18h4"/>',
 'bookmark': '<path d="M18 21l-6-4-6 4V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"/>',
 'chat': '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
 'wa': '<path d="M20.5 11.6a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5 5 16.3A8.5 8.5 0 1 1 20.5 11.6z"/><path d="M9 8.5c0 3.6 2.9 6.5 6.5 6.5l1-1.6-2-1-1 .8a4 4 0 0 1-2.2-2.2l.8-1-1-2z"/>',
 'mail': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>',
 'copy': '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5.5A1.5 1.5 0 0 1 6.5 4H15"/>',
 'tag': '<path d="M3 12V4.5A1.5 1.5 0 0 1 4.5 3H12l9 9-9 9z"/><circle cx="8" cy="8" r="1.5"/>',
 'home': '<path d="M4 10.5 12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.5A1.5 1.5 0 0 1 4 19z"/>',
 'search': '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
 'user': '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1.4-3.6 4.2-5.5 7.5-5.5s6.1 1.9 7.5 5.5"/>',
 'gear': '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
 'file': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
 'bell': '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
 'key': '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.7-8.7M16 7l3 3M14 9l2 2"/>',
}
def I(name, size=16, cls=''):
    c = f' class="{cls}"' if cls else ''
    return f'<svg{c} viewBox="0 0 24 24" width="{size}" height="{size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{P[name]}</svg>'
BACK = lambda id_attr='', extra='': f'<button {id_attr} class="icon back" type="button" data-i18n-aria="back" data-i18n-title="back"{extra}>{I("back",18,"flip")}</button>'
ACCEPT = '.pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain'

html = f'''<!doctype html>
<html lang="en" dir="ltr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Wazifati AI</title>
  <link rel="stylesheet" href="css/app.css">
  <script src="lib/mammoth.browser.min.js" defer></script>
  <script type="module" src="js/sidepanel.js"></script>
</head>
<body class="app">
  <header class="topbar">
    <img class="logo" src="icons/icon32.png" alt="" width="22" height="22">
    <strong class="wordmark" data-i18n="appName">Wazifati AI</strong>
    <span class="spacer"></span>
    <div class="menu-wrap">
      <button id="menuBtn" class="icon" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="menu" data-i18n-aria="menu" data-i18n-title="menu">{I("menu",18)}</button>
      <div id="menu" class="menu" role="menu" hidden>
        <button id="dashBtn" type="button" role="menuitem">{I("dash")}<span data-i18n="dashOpen"></span></button>
        <button id="langToggle" type="button" role="menuitem">{I("globe")}<span data-i18n="langToggle"></span></button>
        <button id="themeToggle" type="button" role="menuitem">{I("moon")}<span id="themeLabel"></span></button>
        <button id="tourBtn" type="button" role="menuitem">{I("tour")}<span data-i18n="tourMenu"></span></button>
        <hr>
        <a id="helpLink" href="help.html" target="_blank" role="menuitem">{I("help")}<span data-i18n="help"></span></a>
      </div>
    </div>
  </header>

  <main>
    <section id="wizard" class="panel wizard" hidden>
      <div data-step="1" class="wz-step">
        <div class="wz-top">
          <div class="seg" role="group" data-i18n-aria="stLanguage">
            <button type="button" data-ob-lang="ar">العربية</button>
            <button type="button" data-ob-lang="en">English</button>
          </div>
        </div>
        <img src="icons/icon128.png" alt="" width="44" height="44" class="wz-logo">
        <h1 data-i18n="ocTitle"></h1>
        <p class="wz-sub" data-i18n="ocSub"></p>
        <label id="wzDrop" class="dropzone" tabindex="0" role="button" aria-describedby="wzCvStatus">
          <input id="wzCv" type="file" accept="{ACCEPT}" hidden>
          <span class="dz-icon">{I("up",18,"ic-up")}{I("check",18,"ic-done")}</span>
          <span id="wzCvLabel" class="dz-title" data-i18n="ocCvDrop"></span>
          <span class="dz-hint" data-i18n="ocCvHint"></span>
        </label>
        <p id="wzCvStatus" class="status" role="status" aria-live="polite"></p>
        <label class="field"><span data-i18n="ocLoc"></span><select id="wzLoc"></select></label>
        <button id="wzGo" class="primary lg wide" type="button" data-i18n="ocGo"></button>
        <p id="wzGoStatus" class="status" role="status" aria-live="polite"></p>
        <div class="wz-links">
          <button id="wzNoCv" class="link" type="button" data-i18n="wzNoCv"></button>
          <span aria-hidden="true">·</span>
          <label class="link" tabindex="0" role="button" id="wzRestoreLabel"><input id="wzRestore" type="file" accept=".json,application/json" hidden><span data-i18n="ocRestore"></span></label>
          <span aria-hidden="true">·</span>
          <button id="wzSkip" class="link" type="button" data-i18n="wzSkip"></button>
        </div>
      </div>
      <div data-step="2" class="wz-step" hidden>
        <img src="icons/icon128.png" alt="" width="44" height="44" class="wz-logo">
        <h2 class="wz-h" data-i18n="ocWorking"></h2>
        <ul id="wzProgress" class="progress" aria-live="polite">
          <li data-stage="cv"><span class="pi" aria-hidden="true"></span><span data-i18n="ocStageCv"></span><small></small></li>
          <li data-stage="kw"><span class="pi" aria-hidden="true"></span><span data-i18n="ocStageKw"></span><small></small></li>
          <li data-stage="fetch"><span class="pi" aria-hidden="true"></span><span data-i18n="ocStageFetch"></span><small></small></li>
          <li data-stage="rank"><span class="pi" aria-hidden="true"></span><span data-i18n="ocStageRank"></span><small></small></li>
        </ul>
        <p id="wzRunStatus" class="status" role="status" aria-live="polite"></p>
        <div class="row center">
          <button id="wzRetry" class="primary" type="button" data-i18n="ocRetry" hidden></button>
          <button id="wzBack" class="ghost" type="button" data-i18n="back" hidden></button>
        </div>
      </div>
      <div data-step="3" class="wz-step" hidden>
        <div class="view-head wz-head">{BACK('id="wzBack3"')}<h2 data-i18n="wzConfirm"></h2></div>
        <label class="field"><span data-i18n="wzName"></span><input id="wzName" autocomplete="name"></label>
        <label class="field"><span data-i18n="wzPhone"></span><input id="wzPhone" type="tel" dir="ltr" inputmode="tel" autocomplete="tel"></label>
        <label class="field"><span data-i18n="wzEmail"></span><input id="wzEmail" type="email" dir="ltr" autocomplete="email"></label>
        <span class="field-label" data-i18n="wzJobs"></span>
        <div id="wzFamilies" class="family-grid"></div>
        <button id="wzNext3" class="primary lg wide" type="button" data-i18n="ocGo"></button>
        <p id="wzStatus3" class="status" role="status"></p>
      </div>
    </section>

    <section id="home" class="panel home" hidden>
      <h1 id="homeHello" class="hello"></h1>
      <div id="genderAsk" class="banner neutral" hidden>
        <span data-i18n="genderAsk"></span>
        <span class="row tight"><button class="small" type="button" data-gender="male" data-i18n="optMale"></button><button class="small" type="button" data-gender="female" data-i18n="optFemale"></button></span>
      </div>
      <div id="detailsCard" class="banner" hidden>
        <span data-i18n="detailsNeed"></span>
        <button id="detailsBtn" class="small" type="button" data-i18n="detailsBtn"></button>
      </div>
      <div class="fill-card">
        <button id="bigFill" class="primary lg wide" type="button">{I("pen",17)}<span data-i18n="bigFill"></span></button>
        <p id="fillHint" class="hint" hidden></p>
        <button id="homeGrant" class="ghost small" type="button" hidden data-i18n="fillGrant"></button>
        <label class="switch"><span data-i18n="autoStep"></span><input id="autoStep" type="checkbox" role="switch"></label>
        <button id="aiDrafts" class="ghost small" type="button">{I("spark",14)}<span data-i18n="aiDrafts"></span></button>
        <p id="homeStatus" class="status" role="status" aria-live="polite"></p>
      </div>
      <div id="pageCard" class="page-card" hidden>
        <div class="pc-main"><span class="pc-k" data-i18n="pageJob"></span><span id="pageTitle" class="pc-t" dir="auto"></span><span id="pageDup" class="warn-line" hidden></span></div>
        <button id="pageSave" class="small" type="button">{I("bookmark",14)}<span id="pageSaveLabel" data-i18n="saveTracker"></span></button>
      </div>
      <ul class="list">
        <li><button id="bigFind" class="row-btn" type="button"><span class="ri">{I("brief")}</span><span class="rb-label" data-i18n="bigFind"></span><span id="bigFindSub" class="rb-meta"></span>{I("chev",16,"chev flip")}</button></li>
        <li><button id="bigTrack" class="row-btn" type="button"><span class="ri">{I("clip")}</span><span class="rb-label" data-i18n="bigTrack"></span><span id="bigTrackSub" class="rb-meta"></span>{I("chev",16,"chev flip")}</button></li>
        <li><button id="bigDash" class="row-btn" type="button"><span class="ri">{I("dash")}</span><span class="rb-label" data-i18n="dashOpen"></span>{I("ext",15,"chev")}</button></li>
      </ul>
    </section>

    <section id="tab-jobs" class="panel" role="tabpanel" hidden>
      <div class="view-head">
        <h2 data-i18n="jobsTitle"></h2>
        <span class="spacer"></span>
        <button id="filterBtn" class="icon" type="button" aria-expanded="false" aria-controls="filters" data-i18n-aria="filters" data-i18n-title="filters">{I("filter",17)}<span id="filterDot" class="dot" hidden></span></button>
        <button id="sjRefresh" class="icon" type="button" data-i18n-aria="refresh" data-i18n-title="refresh">{I("refresh")}</button>
      </div>
      <p class="sj-line"><span id="jobsStatus" role="status" aria-live="polite"></span><span id="jobsWhere" class="where"></span></p>
      <div id="filters" class="filters" hidden>
        <div class="grid">
          <label class="full"><span data-i18n="fCityL"></span><select id="fCity"></select></label>
          <label><span data-i18n="fDaysL"></span><select id="fDays"><option value="1" data-i18n="d1"></option><option value="3" data-i18n="d3"></option><option value="7" data-i18n="d7"></option><option value="15" data-i18n="d15"></option><option value="30" data-i18n="d30"></option></select></label>
          <label><span data-i18n="fLevelL"></span><select id="fLevel"><option value="entry" data-i18n="lvEntry"></option><option value="mid" data-i18n="lvMid"></option><option value="senior" data-i18n="lvSenior"></option><option value="any" data-i18n="lvAny"></option></select></label>
        </div>
        <label class="switch"><span id="fNearbyLabel" data-i18n="fNearby"></span><input id="fNearby" type="checkbox" role="switch"></label>
        <label class="switch"><span data-i18n="fRemote"></span><input id="fRemote" type="checkbox" role="switch"></label>
        <label class="field tight"><span data-i18n="fExcludeL"></span><input id="fExclude" dir="auto" data-i18n-placeholder="fExcludePh"></label>
        <span class="field-label" data-i18n="fSourcesL"></span>
        <div class="chips" id="fSources">
          <label class="chip check-chip"><input type="checkbox" id="fSrcBoards"><span data-i18n="srcBoards"></span></label>
          <label class="chip check-chip"><input type="checkbox" id="fSrcLinkedin"><span>LinkedIn</span></label>
          <label class="chip check-chip"><input type="checkbox" id="fSrcRemote"><span data-i18n="srcRemote"></span></label>
          <label class="chip check-chip"><input type="checkbox" id="fSrcWeb"><span data-i18n="srcWeb"></span></label>
        </div>
        <div class="row">
          <button id="fApply" class="primary small" type="button" data-i18n="fApply"></button>
          <button id="fAlert" class="ghost small" type="button">{I("bell",14)}<span data-i18n="fAlert"></span></button>
        </div>
      </div>
      <button id="nearbyHint" class="chip hint-chip" type="button" hidden></button>
      <input id="jobsFilter" type="search" data-i18n-placeholder="filterPh" data-i18n-aria="filterPh" hidden>
      <ul id="sjSkeleton" class="list skeleton" hidden aria-hidden="true"><li></li><li></li><li></li><li></li></ul>
      <ul id="jobsList" class="list jobs"></ul>
      <details id="alertsBox" class="disclosure">
        <summary data-i18n="alertsTitle"></summary>
        <div class="disc-body"><ul id="alertsList" class="mini"></ul></div>
      </details>
      <details id="kwBox" class="disclosure">
        <summary data-i18n="tabKeywords"></summary>
        <div class="disc-body"><button class="sublink" type="button" data-tab="keywords">{I("tag",14)}<span data-i18n="kwEdit"></span></button></div>
      </details>
      <details id="sitesBox" class="disclosure">
        <summary data-i18n="moreBoards"></summary>
        <div class="disc-body">
          <div class="grid">
            <label><span data-i18n="keyword"></span><select id="sKeyword"></select></label>
            <label><span data-i18n="location"></span><select id="sLocation"></select></label>
          </div>
          <div id="boardButtons" class="boards"></div>
          <p id="searchStatus" class="status" role="status" aria-live="polite"></p>
        </div>
      </details>
      <details id="boardsBox" class="disclosure">
        <summary data-i18n="boardsTitle"></summary>
        <div class="disc-body">
          <form id="boardForm" class="row">
            <input id="boardInput" placeholder="greenhouse:stripe" dir="ltr" data-i18n-aria="boardAdd" data-i18n-title="boardsHint">
            <button type="submit" data-i18n="boardAdd"></button>
          </form>
          <p id="boardStatus" class="status" role="status"></p>
          <ul id="boardList" class="mini"></ul>
          <button id="boardsReset" class="ghost small" type="button" data-i18n="boardsReset"></button>
        </div>
      </details>
    </section>

    <section id="jobView" class="panel jv" hidden>
      <div class="view-head">{BACK('id="jvBack"')}<span class="spacer"></span><span id="jvScore" class="score"></span></div>
      <h2 id="jvTitle" dir="auto"></h2>
      <p id="jvMeta" class="jv-meta" dir="auto"></p>
      <p id="jvSrc" class="jv-src"></p>
      <p id="jvDup" class="warn-line" hidden></p>
      <p id="jvSalary" class="jv-salary" hidden></p>
      <div id="jvTags" class="jv-match"></div>
      <div class="jv-acts">
        <button id="jvKit" class="primary lg wide kit-btn" type="button" data-i18n="applyKit"></button>
        <div class="row wrap">
          <button id="jvOpen" class="ghost small" type="button">{I("ext",14)}<span data-i18n="openPosting"></span></button>
          <button id="jvSave" class="ghost small" type="button" aria-pressed="false">{I("bookmark",14)}<span id="jvSaveLabel"></span></button>
          <button id="jvShare" class="ghost small" type="button">{I("chat",14)}<span data-i18n="shareWa"></span></button>
          <button id="jvContact" class="ghost small" type="button" hidden>{I("wa",14)}<span data-i18n="jvContact"></span></button>
        </div>
      </div>
      <div class="insights">
        <div class="seg ins-tabs" role="tablist">
          <button id="insGapBtn" type="button" role="tab" aria-selected="true" data-i18n="insGap"></button>
          <button id="insPrepBtn" type="button" role="tab" aria-selected="false" data-i18n="insPrep"></button>
        </div>
        <div id="insGap" class="ins-body">
          <p id="gapStatus" class="status" role="status" aria-live="polite"></p>
          <div id="gapHave" class="chips"></div>
          <div id="gapMiss" class="chips"></div>
          <div class="row wrap"><button id="gapTailor" class="ghost small" type="button">{I("spark",14)}<span data-i18n="gapTailor"></span></button></div>
          <textarea id="gapSummary" rows="4" dir="auto" hidden data-i18n-aria="fSummary"></textarea>
          <button id="gapUseSummary" class="small" type="button" hidden data-i18n="gapUse"></button>
        </div>
        <div id="insPrep" class="ins-body" hidden>
          <ol id="prepList" class="prep"></ol>
          <div class="row wrap"><button id="prepAi" class="ghost small" type="button">{I("spark",14)}<span data-i18n="prepMore"></span></button><button id="prepCopy" class="ghost small" type="button">{I("copy",14)}<span data-i18n="kitCopy"></span></button></div>
          <p id="prepStatus" class="status" role="status" aria-live="polite"></p>
        </div>
      </div>
    </section>

    <section id="kit" class="panel kit" hidden>
      <div class="view-head">{BACK('id="kitClose"')}<h2 data-i18n="kitTitle"></h2></div>
      <p id="kitJob" class="kit-job" dir="auto"></p>
      <p id="kitSaved" class="note"></p>
      <h3 data-i18n="kitCover"></h3>
      <textarea id="kitCover" rows="9" dir="auto" data-i18n-aria="kitCover"></textarea>
      <div class="kit-tools"><button id="kitCoverAi" class="ghost small" type="button">{I("spark",14)}<span data-i18n="kitImprove"></span></button><button id="kitTranslate" class="ghost small" type="button" data-i18n="aiTranslateBtn"></button><button id="kitCoverCopy" class="ghost small" type="button" data-i18n="kitCopy"></button></div>
      <h3 data-i18n="kitQs"></h3>
      <div id="kitQs"></div>
      <h3 data-i18n="kitEmail"></h3>
      <input id="kitTo" type="email" dir="ltr" data-i18n-placeholder="orEmail" data-i18n-aria="orEmail">
      <input id="kitSubject" dir="auto" data-i18n-aria="orSubject">
      <textarea id="kitBody" rows="7" dir="auto" data-i18n-aria="orBody"></textarea>
      <div class="kit-tools"><button id="kitGmail" class="ghost small" type="button">{I("mail",14)}<span data-i18n="sendGmail"></span></button><button id="kitWa" class="ghost small" type="button" hidden>{I("wa",14)}<span data-i18n="sendWa"></span></button><button id="kitEmailCopy" class="ghost small" type="button" data-i18n="kitCopy"></button></div>
      <p id="kitStatus" class="status" role="status" aria-live="polite"></p>
      <div class="kit-foot">
        <button id="kitApplied" class="primary" type="button" data-i18n="kitApplied"></button>
        <button id="kitOpen" class="icon" type="button" data-i18n-aria="kitOpenJob" data-i18n-title="kitOpenJob">{I("ext")}</button>
        <button id="kitCopyAll" class="icon" type="button" data-i18n-aria="kitCopyAll" data-i18n-title="kitCopyAll">{I("copy")}</button>
      </div>
    </section>

    <section id="tab-keywords" class="panel" role="tabpanel" hidden>
      <div class="view-head">{BACK('', ' data-back="jobs"')}<h2 data-i18n="kwTitle"></h2><span class="spacer"></span>
        <button id="kwAi" class="ghost small" type="button">{I("spark",14)}<span data-i18n="kwAi"></span></button></div>
      <form id="kwForm" class="row">
        <input id="kwInput" data-i18n-placeholder="kwPlaceholder" data-i18n-aria="kwPlaceholder" maxlength="60">
        <button type="submit" data-i18n="kwAdd"></button>
      </form>
      <div id="kwSyn" class="syn" hidden></div>
      <p id="kwStatus" class="status" role="status" aria-live="polite"></p>
      <div class="row between"><span class="field-label" data-i18n="kwActive"></span><button id="kwSuggest" class="ghost small" type="button" data-i18n="kwSuggest"></button></div>
      <div id="kwChips" class="chips"></div>
    </section>

    <section id="tab-tracker" class="panel" role="tabpanel" hidden>
      <div class="view-head"><h2 data-i18n="trTitle"></h2><span id="goalText" class="badge"></span><span class="spacer"></span><button class="sublink" type="button" data-tab="outreach">{I("mail",14)}<span data-i18n="tabOutreach"></span></button></div>
      <div class="meter"><span id="goalBar"></span></div>
      <div id="trFilters" class="chips scroll"></div>
      <p id="trStatus" class="status" role="status" aria-live="polite"></p>
      <ul id="trList" class="list"></ul>
      <details id="trAdd" class="disclosure">
        <summary data-i18n="trAddTitle"></summary>
        <div class="disc-body">
          <form id="trForm" class="grid">
            <label class="full"><span data-i18n="trJobTitle"></span><input name="title" required></label>
            <label><span data-i18n="trCompany"></span><input name="company"></label>
            <label><span data-i18n="trUrl"></span><input name="url" type="url" dir="ltr"></label>
            <div class="row full">
              <button id="trCurrent" class="ghost small" type="button" data-i18n="trAddCurrent"></button>
              <span class="spacer"></span>
              <button class="primary small" type="submit" data-i18n="trAdd"></button>
            </div>
          </form>
        </div>
      </details>
      <div class="row wrap">
        <button id="exportCsv" class="ghost small" type="button" data-i18n="exportCsv"></button>
        <button id="exportJson" class="ghost small" type="button" data-i18n="exportJson"></button>
        <label class="ghost small button" tabindex="0" role="button" id="importLabel"><input id="importFile" type="file" accept=".json,.csv,application/json,text/csv" hidden><span data-i18n="importFile"></span></label>
      </div>
    </section>

    <section id="tab-outreach" class="panel" role="tabpanel" hidden>
      <div class="view-head">{BACK('', ' data-back="tracker"')}<h2 data-i18n="orTitle"></h2></div>
      <div class="channels">
        <div class="channel"><span class="ch-ic">{I("wa",16)}</span><span class="ch-name">WhatsApp</span><span id="waState" class="ch-state"></span><button id="waLink" class="small" type="button" data-i18n="waLink"></button></div>
        <div class="channel"><span class="ch-ic">{I("mail",16)}</span><span class="ch-name">Gmail</span><span id="gmState" class="ch-state"></span><button id="gmOpen" class="small" type="button" data-i18n="gmCheck"></button></div>
      </div>
      <div class="grid">
        <label class="full"><span data-i18n="orJob"></span><select id="orJob"></select></label>
        <label><span data-i18n="orTemplate"></span>
          <select id="orTemplate"><option value="application" data-i18n="tplApplication"></option><option value="followup" data-i18n="tplFollowup"></option><option value="thankyou" data-i18n="tplThankyou"></option><option value="networking" data-i18n="tplNetworking"></option></select></label>
        <label><span data-i18n="orLang"></span><select id="orLang"><option value="en">English</option><option value="ar">العربية</option></select></label>
        <label><span data-i18n="orCompany"></span><input id="orCompany"></label>
        <label><span data-i18n="orRole"></span><input id="orRole"></label>
        <label><span data-i18n="orRecipient"></span><input id="orRecipient"></label>
        <label><span data-i18n="orEmail"></span><input id="orEmail" type="email" dir="ltr"></label>
        <label class="full"><span data-i18n="orPhone"></span><input id="orPhone" type="tel" dir="ltr" inputmode="tel" placeholder="05XXXXXXXX"></label>
        <label class="full"><span data-i18n="orSubject"></span><input id="orSubject"></label>
        <label class="full"><span data-i18n="orBody"></span><textarea id="orBody" rows="10"></textarea></label>
      </div>
      <label class="check"><input id="orAttach" type="checkbox" checked><span data-i18n="orAttach"></span></label>
      <div class="row wrap">
        <button id="orGmail" class="primary small" type="button">{I("mail",14)}<span data-i18n="sendGmail"></span></button>
        <button id="orWa" class="small" type="button">{I("wa",14)}<span data-i18n="sendWa"></span></button>
        <button id="orAi" class="ghost small" type="button">{I("spark",14)}<span data-i18n="orAiCover"></span></button>
        <button id="orCopy" class="ghost small" type="button" data-i18n="orCopy"></button>
        <button id="orMailto" class="ghost small" type="button" data-i18n="orMailto"></button>
        <button id="orUseCover" class="ghost small" type="button" data-i18n="orUseAsCover"></button>
      </div>
      <p id="orStatus" class="status" role="status" aria-live="polite"></p>
      <details class="disclosure">
        <summary data-i18n="orSummaryTitle"></summary>
        <div class="disc-body">
          <div class="row">
            <input id="orMyWa" data-i18n-placeholder="orMyWa" data-i18n-aria="orMyWa" dir="ltr" inputmode="tel">
            <button id="orSummary" type="button" data-i18n="orSummaryBtn"></button>
          </div>
        </div>
      </details>
    </section>

    <section id="tab-profile" class="panel" role="tabpanel" hidden>
      <div class="view-head"><h2 data-i18n="profileTitle"></h2><span id="completeness" class="badge"></span><span class="spacer"></span><button class="sublink" type="button" data-tab="answers">{I("chat",14)}<span data-i18n="tabAnswers"></span></button></div>
      <div class="meter"><span id="completenessBar"></span></div>
      <label id="dropzone" class="dropzone cv-row" tabindex="0" role="button">
        <input id="cvFile" type="file" accept="{ACCEPT}" hidden>
        <span class="dz-icon">{I("file")}</span>
        <span class="dz-text"><span id="cvName" class="dz-title" data-i18n="cvTitle"></span><span class="dz-hint" data-i18n="cvDrop"></span></span>
      </label>
      <p id="cvStatus" class="status" role="status" aria-live="polite"></p>
      <div class="srow plain"><span data-i18n="fGender"></span><span class="seg" id="genderSeg" role="group" data-i18n-aria="fGender"><button type="button" data-gender="male" data-i18n="optMale"></button><button type="button" data-gender="female" data-i18n="optFemale"></button></span></div>
      <p id="genderNote" class="note"></p>
      <form id="profileForm" autocomplete="off">
        <h3 data-i18n="contact"></h3>
        <div class="grid">
          <label class="full"><span data-i18n="fName"></span><input name="name"></label>
          <label><span data-i18n="fFirst"></span><input name="firstName"></label>
          <label><span data-i18n="fLast"></span><input name="lastName"></label>
          <label><span data-i18n="fEmail"></span><input name="email" type="email" dir="ltr"></label>
          <label><span data-i18n="fPhone"></span><input name="phone" type="tel" dir="ltr"></label>
          <label><span data-i18n="fCity"></span><input name="city" list="cityList"></label>
          <label><span data-i18n="fCountry"></span><input name="country"></label>
        </div>
        <datalist id="cityList"></datalist>
        <h3 data-i18n="gcc"></h3>
        <div class="grid">
          <label><span data-i18n="fNationality"></span><input name="nationality"></label>
          <label><span data-i18n="fIdType"></span>
            <select name="idType"><option value="" data-i18n="optNone"></option><option value="Saudi National ID" data-i18n="idSaudi"></option><option value="Iqama (transferable)" data-i18n="idIqamaT"></option><option value="Iqama (not transferable)" data-i18n="idIqamaNT"></option><option value="GCC National ID" data-i18n="idGcc"></option><option value="Visit visa / Passport" data-i18n="idVisa"></option><option value="Other" data-i18n="idOther"></option></select></label>
          <label><span data-i18n="fNotice"></span>
            <select name="noticePeriod"><option value="" data-i18n="optNone"></option><option value="Immediately" data-i18n="nImmediate"></option><option value="2 weeks" data-i18n="n2w"></option><option value="1 month" data-i18n="n1m"></option><option value="2 months" data-i18n="n2m"></option><option value="3 months" data-i18n="n3m"></option></select></label>
          <label><span data-i18n="fSalary"></span><input name="expectedSalary" type="number" min="0" step="500" dir="ltr"></label>
          <label><span data-i18n="fRelocate"></span>
            <select name="relocate"><option value="" data-i18n="optNone"></option><option value="yes" data-i18n="optYes"></option><option value="no" data-i18n="optNo"></option></select></label>
        </div>
        <h3 data-i18n="education"></h3>
        <div class="grid">
          <label class="full"><span data-i18n="fUniversity"></span><input name="university"></label>
          <label class="full"><span data-i18n="fDegree"></span><input name="degree"></label>
          <label><span data-i18n="fGradYear"></span><input name="graduationYear" inputmode="numeric" dir="ltr"></label>
          <label><span data-i18n="fGpa"></span><input name="gpa" dir="ltr"></label>
          <label class="full"><span data-i18n="fEducation"></span><textarea name="education" rows="3"></textarea></label>
        </div>
        <h3 data-i18n="links"></h3>
        <div class="grid">
          <label class="full"><span data-i18n="fLinkedin"></span><input name="linkedin" type="url" dir="ltr"></label>
          <label><span data-i18n="fGithub"></span><input name="github" type="url" dir="ltr"></label>
          <label><span data-i18n="fPortfolio"></span><input name="portfolio" type="url" dir="ltr"></label>
        </div>
        <h3 data-i18n="more"></h3>
        <div class="grid">
          <label class="full"><span data-i18n="fSkills"></span><textarea name="skills" rows="3"></textarea></label>
          <label class="full"><span data-i18n="fExperience"></span><textarea name="experience" rows="4"></textarea></label>
          <label class="full"><span data-i18n="fSummary"></span><textarea name="summary" rows="2"></textarea></label>
          <label class="full"><span data-i18n="fCover"></span><textarea name="coverLetter" rows="6"></textarea></label>
        </div>
        <div class="form-foot">
          <button type="button" id="genCover" class="ghost small" data-i18n="fCoverGen"></button>
          <button type="button" id="aiSummary" class="ghost small">{I("spark",14)}<span data-i18n="aiSummaryBtn"></span></button>
          <button type="button" id="aiTranslate" class="ghost small" data-i18n="aiTranslateBtn"></button>
          <span class="spacer"></span>
          <span id="profileSaved" class="small muted" role="status"></span>
          <button type="submit" class="primary" data-i18n="save"></button>
        </div>
      </form>
    </section>

    <section id="tab-answers" class="panel" role="tabpanel" hidden>
      <div class="view-head">{BACK('', ' data-back="profile"')}<h2 data-i18n="ansTitle"></h2></div>
      <form id="ansForm" class="grid">
        <label class="full"><span data-i18n="ansQ"></span><input id="ansQ" dir="auto" maxlength="300" required></label>
        <label class="full"><span data-i18n="ansA"></span><textarea id="ansA" rows="3" dir="auto" maxlength="3000" required></textarea></label>
        <div class="row full"><button id="ansAi" class="ghost small" type="button">{I("spark",14)}<span data-i18n="ansAi"></span></button><span class="spacer"></span><button class="primary small" type="submit" data-i18n="ansAdd"></button></div>
      </form>
      <p id="ansStatus" class="status" role="status" aria-live="polite"></p>
      <div id="ansCommon" class="chips"></div>
      <ul id="ansList" class="cards"></ul>
      <div class="group"><label class="srow"><span data-i18n="ansCapture"></span><select id="ansCapture"><option value="ask" data-i18n="capAsk"></option><option value="auto" data-i18n="capAuto"></option><option value="off" data-i18n="capOff"></option></select></label></div>
    </section>

    <section id="tab-settings" class="panel" role="tabpanel" hidden>
      <div class="view-head"><h2 data-i18n="stTitle"></h2></div>
      <div class="group">
        <label class="srow"><span data-i18n="stLanguage"></span><select id="stLang"><option value="en">English</option><option value="ar">العربية</option></select></label>
        <label class="srow"><span data-i18n="stTheme"></span><select id="stTheme"><option value="system" data-i18n="thSystem"></option><option value="light" data-i18n="thLight"></option><option value="dark" data-i18n="thDark"></option></select></label>
      </div>
      <h3 data-i18n="stAi"></h3>
      <div class="group ai-key">
        <div class="srow col">
          <div class="key-row">
            <span class="key-ic">{I("key",16)}</span>
            <input id="aiKey" type="password" dir="ltr" autocomplete="off" spellcheck="false" data-i18n-placeholder="aiKeyPh" data-i18n-aria="aiKeyL">
            <button id="aiKeySave" class="primary small" type="button" data-i18n="aiKeySave"></button>
          </div>
          <p id="aiKeyStatus" class="key-status" role="status" aria-live="polite"></p>
          <div class="row tight"><button id="aiKeyRemove" class="ghost small" type="button" hidden data-i18n="aiKeyRemove"></button><button id="aiKeyGet" class="link" type="button" data-i18n="aiKeyGet"></button></div>
        </div>
        <details class="disclosure inset">
          <summary data-i18n="stAdvanced"></summary>
          <div class="disc-body">
            <label class="srow switch plain"><span data-i18n="aiChromeLabel"></span><input id="aiChrome" type="checkbox" role="switch"></label>
            <p class="note" id="aiChromeStatus"></p>
            <div id="aiProviders"></div>
            <div class="row"><button id="aiTest" class="small" type="button" data-i18n="aiTestAll"></button><span id="aiStatus" class="small" role="status"></span></div>
          </div>
        </details>
      </div>
      <h3 data-i18n="stAlerts"></h3>
      <div class="group">
        <label class="srow switch"><span data-i18n="stNudge"></span><input id="stNudge" type="checkbox" role="switch"></label>
        <label class="srow"><span data-i18n="stEvery"></span><select id="stEvery"><option value="6" data-i18n="every6"></option><option value="12" data-i18n="every12"></option><option value="24" data-i18n="every24"></option></select></label>
        <div class="srow"><span id="nudgeStatus" class="small muted" role="status"></span><button id="stNudgeNow" class="ghost small" type="button" data-i18n="stNudgeNow"></button></div>
      </div>
      <h3 data-i18n="stApps"></h3>
      <div class="group">
        <label class="srow"><span data-i18n="stGoal"></span><input id="stGoal" type="number" min="1" max="50" dir="ltr"></label>
        <label class="srow"><span data-i18n="stReminder"></span><input id="stReminder" type="number" min="0" max="60" dir="ltr"></label>
        <label class="srow switch"><span data-i18n="stOverwrite"></span><input id="stOverwrite" type="checkbox" role="switch"></label>
      </div>
      <h3 data-i18n="stData"></h3>
      <div class="group">
        <div class="srow"><span data-i18n="stBackup"></span><span class="row tight"><button id="stExport" class="ghost small" type="button" data-i18n="stExportAll"></button><label class="ghost small button" tabindex="0" role="button" id="stImportLabel"><input id="stImport" type="file" accept=".json,application/json" hidden><span data-i18n="stImportAll"></span></label></span></div>
        <div class="srow"><span data-i18n="stDeleteLabel"></span><button id="stDelete" class="danger small" type="button" data-i18n="stDeleteAll"></button></div>
      </div>
      <p id="stStatus" class="status" role="status" aria-live="polite"></p>
      <p class="about"><a id="aboutHelp" href="help.html" target="_blank" data-i18n="stHelp"></a> · <a id="aboutPrivacy" href="privacy.html" target="_blank" data-i18n="stPrivacyPolicy"></a> · <span id="versionText"></span></p>
    </section>
  </main>

  <nav class="tabs" role="tablist" data-i18n-aria="navLabel">
    <button type="button" role="tab" data-tab="home" aria-selected="false">{I("home",20)}<span data-i18n="tabHome"></span></button>
    <button type="button" role="tab" data-tab="jobs" aria-selected="false">{I("search",20)}<span data-i18n="tabJobs"></span></button>
    <button type="button" role="tab" data-tab="tracker" aria-selected="false">{I("clip",20)}<span data-i18n="tabTracker"></span></button>
    <button type="button" role="tab" data-tab="profile" aria-selected="false">{I("user",20)}<span data-i18n="tabProfile"></span></button>
    <button type="button" role="tab" data-tab="settings" aria-selected="false">{I("gear",20)}<span data-i18n="tabSettings"></span></button>
  </nav>

  <div id="sheet" class="sheet-wrap" hidden>
    <div class="sheet-scrim" data-sheet-close></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">
      <h2 id="sheetTitle"></h2>
      <div id="sheetBody" class="sheet-body"></div>
      <div id="sheetActions" class="sheet-actions"></div>
    </div>
  </div>

  <div id="tour" class="tour" hidden>
    <div id="tourSpot" class="tour-spot"></div>
    <div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tourTitle">
      <p id="tourStep" class="tour-step"></p>
      <h2 id="tourTitle"></h2>
      <p id="tourText" class="tour-text"></p>
      <div class="tour-foot">
        <button id="tourSkip" class="ghost small" type="button" data-i18n="tourSkip"></button>
        <span class="spacer"></span>
        <button id="tourPrev" class="small" type="button" data-i18n="back"></button>
        <button id="tourNext" class="primary small" type="button" data-i18n="tourNext"></button>
      </div>
    </div>
  </div>
  <div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
</body>
</html>
'''
open(os.path.join(ROOT, 'extension', 'sidepanel.html'), 'w').write(html)
print('ok', len(html))
