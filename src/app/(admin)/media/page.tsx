"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function MediaPage() {
  const router = useRouter();

  useEffect(() => {
    router.push("/media/image");
  }, [router]);

  return null;
}
