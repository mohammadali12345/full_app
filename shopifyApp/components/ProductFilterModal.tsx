    import { Modal, View, Text, Button, TouchableOpacity, StyleSheet } from 'react-native';
    import { useState } from 'react';

    export default function ProductFilterModal({ visible, onClose, onApply }: any) {
    const [selectedCategory, setSelectedCategory] = useState(''); // Add more filters if needed

    return (
        <Modal visible={visible} animationType="slide" transparent>
        <View style={styles.overlay}>
            <View style={styles.container}>
            <Text style={styles.title}>Filter Products</Text>

            <TouchableOpacity onPress={() => setSelectedCategory('makeup')}>
                <Text style={styles.option}>Makeup</Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={() => setSelectedCategory('skincare')}>
                <Text style={styles.option}>Skincare</Text>
            </TouchableOpacity>

            <View style={styles.buttons}>
                <Button title="Apply" onPress={() => onApply({ category: selectedCategory })} />
                <Button title="Close" onPress={onClose} color="gray" />
            </View>
            </View>
        </View>
        </Modal>
    );
    }

    const styles = StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.4)' },
    container: { margin: 20, backgroundColor: 'white', borderRadius: 10, padding: 20 },
    title: { fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
    option: { paddingVertical: 10, fontSize: 16 },
    buttons: { marginTop: 20 },
    });
