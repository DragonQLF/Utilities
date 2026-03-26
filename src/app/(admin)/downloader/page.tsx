"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function DownloaderPage() {
  const router = useRouter();

  useEffect(() => {
    router.push("/downloader/youtube");
  }, [router]);

  return null;
}
