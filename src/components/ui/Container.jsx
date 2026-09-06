/**
 * Consistent max-width + gutter wrapper used by every section.
 * Uses logical padding (px) so it behaves correctly in both LTR and RTL.
 */
export default function Container({ as: Tag = "div", className = "", children, ...props }) {
  return (
    <Tag className={`mx-auto w-full max-w-[1240px] px-5 sm:px-8 lg:px-10 ${className}`} {...props}>
      {children}
    </Tag>
  );
}
