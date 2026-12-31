import { useLocalSearchParams } from "expo-router";
import { ReaderScreen } from "@/features/reader/reader-screen";

export default function MessageRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ReaderScreen id={id} />;
}
