// Plain anchor for file downloads served by API routes (CSV / Markdown with
// Content-Disposition: attachment). next/link would try a client-side
// navigation, which is wrong for a download, so the lint rule is disabled
// for this one element.
export default function DownloadLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <a href={href} download className={className}>
      {children}
    </a>
  );
}
