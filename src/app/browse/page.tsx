import { filtersFromPageParams, type RawSearchParams } from "@/lib/searchParams";
import BrowseClient from "./BrowseClient";

export const dynamic = "force-dynamic";

// Facet filters in the query string (from SDO intelligence drill-downs) are
// applied on first load; the client component owns everything after that.
export default async function BrowsePage({ searchParams }: { searchParams: Promise<RawSearchParams> }) {
  return <BrowseClient initialFilters={filtersFromPageParams(await searchParams)} />;
}
