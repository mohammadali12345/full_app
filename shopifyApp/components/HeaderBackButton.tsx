import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';

/** Large targets — small buttons frustrate real devices */
const MIN_TOUCH = 64;
const DEFAULT_ICON = 26;

export type HeaderBackButtonProps = Omit<PressableProps, 'children' | 'style'> & {
    iconColor?: string;
    iconSize?: number;
    style?: StyleProp<ViewStyle>;
};

export function HeaderBackButton({
    iconColor = '#000',
    iconSize = DEFAULT_ICON,
    hitSlop = 30,
    style,
    ...rest
}: HeaderBackButtonProps) {
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={hitSlop}
            android_ripple={{ color: 'rgba(0,0,0,0.1)', borderless: true, radius: 48 }}
            style={({ pressed }) => [
                {
                    minWidth: MIN_TOUCH,
                    minHeight: MIN_TOUCH,
                    justifyContent: 'center',
                    alignItems: 'center',
                    opacity: pressed ? 0.75 : 1,
                },
                style,
            ]}
            {...rest}
        >
            <FontAwesome name="arrow-left" size={iconSize} color={iconColor} />
        </Pressable>
    );
}
