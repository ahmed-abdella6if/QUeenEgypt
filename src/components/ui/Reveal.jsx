import { useInViewOnce } from "../../hooks/useInViewOnce";

export default function Reveal({ as: Tag = "div", className = "", children, ...props }) {
  const [ref, inView] = useInViewOnce();

  return (
    <Tag
      ref={ref}
      className={`transition-all duration-700 ease-[var(--ease-standard)] ${
        inView ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
      } ${className}`}
      {...props}
    >
      {children}
    </Tag>
  );
}
