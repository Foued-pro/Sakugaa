"use client";

import { useState, type ComponentProps } from "react";
import Link from "next/link";

/** Lien qui prépare la page dès que la souris passe dessus, pour gagner du temps au clic. */
export function HoverLink({ onPointerEnter, ...props }: ComponentProps<typeof Link>) {
    const [near, setNear] = useState(false);
    return (
        <Link
            {...props}
            prefetch={near}
            onPointerEnter={(event) => {
                setNear(true);
                onPointerEnter?.(event);
            }}
        />
    );
}
