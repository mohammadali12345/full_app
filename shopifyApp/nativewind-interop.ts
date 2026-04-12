/**
 * Ensure `className` is applied in production (APK) for RN primitives that
 * don't always receive NativeWind's default interop the same as in Expo Go.
 * Safe to import once at app entry — cssInterop is idempotent per component.
 */
import { cssInterop } from "nativewind";
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  SectionList,
  TextInput,
  TouchableHighlight,
  TouchableOpacity,
} from "react-native";

const classToStyle = { className: "style" } as const;

cssInterop(Pressable, classToStyle);
cssInterop(TouchableOpacity, classToStyle);
cssInterop(TouchableHighlight, classToStyle);
cssInterop(ScrollView, classToStyle);
cssInterop(FlatList, classToStyle);
cssInterop(SectionList, classToStyle);
cssInterop(TextInput, classToStyle);
cssInterop(Image, classToStyle);
