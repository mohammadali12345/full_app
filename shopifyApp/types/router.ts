// Type definitions for expo-router navigation
import { Href } from 'expo-router';

export type RouteParams = {
    [key: string]: string | number | undefined;
};

export type NavigationPath =
    | '/collection/[handle]'
    | '/product/[id]'
    | '/(tabs)/product-details'
    | Href;

export interface NavigationParams {
    pathname: NavigationPath;
    params?: RouteParams;
}


















