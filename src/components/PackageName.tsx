import { Fragment } from "react";

/** Long names may only break after a separator: org.apache.logging.log4j: log4j-core */
export function PackageName({ name }: { name: string }) {
  return name.split(/(?<=[/:.])/).map((part, index) => <Fragment key={index}>{index > 0 && <wbr />}{part}</Fragment>);
}
