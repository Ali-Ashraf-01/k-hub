import "./smoke-setup.js";

import { renderToString } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { LanguageProvider } from "../src/context/LanguageContext.jsx";
import { AuthProvider } from "../src/context/AuthContext.jsx";
import { CatalogProvider } from "../src/context/CatalogContext.jsx";
import { NotificationProvider } from "../src/context/NotificationContext.jsx";
import { TournamentProvider } from "../src/context/TournamentContext.jsx";
import { UserProfileProvider } from "../src/context/UserProfileContext.jsx";
import HomePage from "../src/pages/HomePageNew.jsx";
import App from "../src/App.jsx";
import VenuesListPage from "../src/pages/VenuesListPage.jsx";
import VenueDetailsPage from "../src/pages/VenueDetailsPage.jsx";
import VenueCard from "../src/components/VenueCard.jsx";
import VenueHoursList from "../src/components/VenueHoursList.jsx";
import VenueMenu from "../src/components/VenueMenu.jsx";
import VenueAdminPanel from "../src/components/VenueAdminPanel.jsx";
import { seedVenues } from "../src/data/venues.js";
import { isOpenNow } from "../src/utils/venueHours.js";
import { getVenue, setManualOverride } from "../src/services/venueRepository.js";

const results = [];

function check(label, fn) {
  try {
    const message = fn();
    results.push({ ok: true, label, message: message ?? "" });
  } catch (error) {
    results.push({ ok: false, label, message: error?.message ?? String(error) });
  }
}

async function checkAsync(label, fn) {
  try {
    const message = await fn();
    results.push({ ok: true, label, message: message ?? "" });
  } catch (error) {
    results.push({ ok: false, label, message: error?.message ?? String(error) });
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/** Renders `node` inside the providers every page relies on. */
function render(path, node) {
  return renderToString(
    <LanguageProvider>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>{node}</AuthProvider>
      </MemoryRouter>
    </LanguageProvider>
  );
}

function renderPage(entryPath, routePath, element) {
  return render(
    entryPath,
    <Routes>
      <Route path={routePath} element={element} />
    </Routes>
  );
}

/** Renders the real <App /> with the same provider stack as main.jsx. */
function renderApp(path) {
  return render(
    path,
    <NotificationProvider>
      <CatalogProvider>
        <TournamentProvider>
          <UserProfileProvider>
            <App />
          </UserProfileProvider>
        </TournamentProvider>
      </CatalogProvider>
    </NotificationProvider>
  );
}

/* ------------------------------------------------ component renders */

const cafe = seedVenues.find((v) => v.id === "bean-corner");
const forcedOpen = seedVenues.find((v) => v.manualOverride === "open");

check("VenueCard renders name + status badge", () => {
  const out = render("/venues/cafes/bean-corner", <VenueCard venue={cafe} />);
  assert(out.includes("بان كورنر"), "Arabic name missing");
  assert(/مفتوح الآن|مغلق/.test(out), "status badge missing");
  assert(out.includes("/venues/cafes/bean-corner"), "link target missing");
});

check("VenueCard honours a forced-open override", () => {
  assert(isOpenNow(forcedOpen) === true, "override open should win");
  const out = render("/venues/sportswear/urban-kicks", <VenueCard venue={forcedOpen} />);
  assert(out.includes("مفتوح الآن"), "forced-open badge missing");
});

check("VenueHoursList lists all 7 days", () => {
  const out = render("/", <VenueHoursList venue={cafe} />);
  const days = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
  days.forEach((day) => assert(out.includes(day), `missing day ${day}`));
  assert(out.includes("08:00 – 23:00"), "hours range missing");
});

check("VenueMenu groups items by category", () => {
  const out = render("/", <VenueMenu venue={cafe} />);
  assert(out.includes("مشروبات ساخنة"), "category missing");
  assert(out.includes("إسبريسو"), "item missing");
  assert(out.includes("غير متاح"), "unavailable flag missing");
  assert(out.includes("45"), "price missing");
});

check("VenueMenu shows empty state when no categories", () => {
  const out = render("/", <VenueMenu venue={{ ...cafe, menuCategories: [] }} />);
  assert(out.includes("لا توجد قائمة بعد"), "empty state missing");
});

check("VenueAdminPanel renders all admin sections", () => {
  const out = render("/", <VenueAdminPanel venue={cafe} onVenueChange={() => {}} />);
  ["إدارة المكان","الحالة اليدوية","بيانات المكان","مواعيد العمل","إدارة القائمة"]
    .forEach((text) => assert(out.includes(text), `missing section "${text}"`));
  assert(out.includes("تلقائي"), "auto override button missing");
  assert(out.includes("حفظ المواعيد"), "save hours button missing");
});

/* ------------------------------------------------------- page renders */

check("Venues list page: unknown type shows friendly not-found", () => {
  const out = renderPage("/venues/spas", "/venues/:type", <VenuesListPage />);
  assert(out.includes("المكان غير موجود"), "not-found title missing");
  assert(out.includes("رجوع للرئيسية"), "back home link missing");
});

check("Venue details page: unknown id renders safely", () => {
  const out = renderPage("/venues/cafes/nope", "/venues/:type/:id", <VenueDetailsPage />);
  assert(out.includes("جاري التحميل"), "expected loading state before async resolves");
  assert(!out.includes("undefined"), "rendered an undefined value");
});

check("Venue details page: valid id renders without crashing", () => {
  const out = renderPage("/venues/cafes/bean-corner", "/venues/:type/:id", <VenueDetailsPage />);
  assert(out.includes("جاري التحميل"), "loading state missing");
});

check("Venues list page: valid type renders loading state", () => {
  const out = renderPage("/venues/restaurants", "/venues/:type", <VenuesListPage />);
  assert(out.includes("جاري التحميل"), "loading state missing");
  assert(out.includes("المطاعم"), "type title missing");
});

check("Home page links the three venue cards", () => {
  const out = render(
    "/",
    <CatalogProvider>
      <HomePage />
    </CatalogProvider>
  );
  ["/venues/cafes", "/venues/restaurants", "/venues/sportswear"].forEach((href) =>
    assert(out.includes(`href="${href}"`), `missing link ${href}`)
  );
  assert((out.match(/class="hn-facility"/g) || []).length === 6, "expected 6 facility cards");
});

/* ------------------------------------------------- real App routing */

check("App: /venues/cafes matches the list route, not the details route", () => {
  const out = renderApp("/venues/cafes");
  assert(out.includes("المقاهي"), "list page title missing");
  assert(!out.includes("المكان غير موجود"), "fell through to not-found");
});

check("App: /venues/restaurants matches the list route", () => {
  const out = renderApp("/venues/restaurants");
  assert(out.includes("المطاعم"), "list page title missing");
});

check("App: /venues/sportswear matches the list route", () => {
  const out = renderApp("/venues/sportswear");
  assert(out.includes("مستلزمات رياضية"), "list page title missing");
});

check("App: /venues/:type/:id matches the details route", () => {
  const out = renderApp("/venues/cafes/bean-corner");
  assert(out.includes("جاري التحميل"), "details page did not render");
  assert(!out.includes("المقاهي</h1>"), "matched the list route instead");
});

check("App: unknown venue type falls through to a friendly not-found", () => {
  const out = renderApp("/venues/spas");
  assert(out.includes("المكان غير موجود"), "not-found title missing");
});

/* ------------------------------------------------- repository behaviour */

await checkAsync("repository: getVenue returns a valid venue", async () => {
  const venue = await getVenue("cafes", "bean-corner");
  assert(venue && venue.id === "bean-corner", "venue not returned");
  assert(venue.type === "cafes", "wrong type");
});

await checkAsync("repository: getVenue returns null for an unknown id", async () => {
  const venue = await getVenue("cafes", "does-not-exist");
  assert(venue === null, `expected null, got ${venue && venue.id}`);
});

await checkAsync("repository: getVenue rejects a mismatched type", async () => {
  const venue = await getVenue("restaurants", "bean-corner");
  assert(venue === null, "id from another type must not be returned");
});

await checkAsync("repository: manual override persists across reads", async () => {
  const updated = await setManualOverride("bean-corner", "open");
  assert(updated.manualOverride === "open", "override not applied");
  const reread = await getVenue("cafes", "bean-corner");
  assert(reread.manualOverride === "open", "override not persisted");
  assert(isOpenNow(reread) === true, "forced open must be open at any hour");
  await setManualOverride("bean-corner", "auto");
  const restored = await getVenue("cafes", "bean-corner");
  assert(restored.manualOverride === "auto", "could not restore auto");
});

await checkAsync("repository: rejects an invalid override value", async () => {
  try {
    await setManualOverride("bean-corner", "sideways");
  } catch (error) {
    assert(String(error.message).includes("overrideInvalid"), `wrong error: ${error.message}`);
    return;
  }
  throw new Error("expected a rejection");
});

/* ------------------------------------------------------ report */

let failed = 0;
for (const result of results) {
  if (result.ok) {
    console.log(`  ok   ${result.label}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${result.label}\n         ${result.message}`);
  }
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);
if (failed > 0) process.exit(1);
