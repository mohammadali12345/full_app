    // components/SearchBar.tsx
    import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
    import { FontAwesome } from '@expo/vector-icons';
    import { useRouter } from 'expo-router';

    export default function SearchBar() {
    const router = useRouter();

    return (
        <TouchableOpacity
        onPress={() => router.push('/search')}
        style={styles.container}
        activeOpacity={0.8}
        >
        <FontAwesome name="search" size={18} color="#555" style={styles.icon} />
        <Text style={styles.placeholder}>Search products...</Text>
        </TouchableOpacity>
    );
    }

    const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        backgroundColor: '#f0f0f0',
        borderRadius: 30,
        paddingVertical: 10,
        paddingHorizontal: 16,
        alignItems: 'center',
        marginTop: 8,
        elevation: 2,
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowOffset: { width: 0, height: 2 },
        shadowRadius: 4,
    },
    icon: {
        marginRight: 10,
    },
    placeholder: {
        fontSize: 15,
        color: '#666',
    },
    });
