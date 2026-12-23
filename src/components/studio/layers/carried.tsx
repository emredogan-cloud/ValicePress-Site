import * as React from "react";
import type { ReactNode } from "react";

type Transition = React.ComponentType<{ name: string; share: string; default: string; children: ReactNode }>;
// Next's own React has it; the plain one that the unit tests run on may not yet.
const ViewTransition = (React as unknown as { ViewTransition?: Transition }).ViewTransition;

/**
 * A product's picture that has a counterpart on another page. When a link leads there,
 * the browser carries it from its place here to its place there (`::view-transition` in
 * light.css). At most one on a page may have a product's name.
 */
export function Carried({ name, children }: { name?: string; children: ReactNode }) {
  if (!ViewTransition || !name) return children;
  return (
    <ViewTransition name={`part-${name}`} share="carried" default="none">
      {children}
    </ViewTransition>
  );
}
