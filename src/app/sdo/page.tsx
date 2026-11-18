import { redirect } from "next/navigation";

// The narrative report generator that used to live here was removed; the
// SDO intelligence pages start at the overview.
export default function SdoIndexPage() {
  redirect("/sdo/overview");
}
