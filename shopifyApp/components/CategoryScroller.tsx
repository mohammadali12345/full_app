import { useEffect, useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { fetchCategories } from '../api/shopify';
import { logger } from '../utils/logger';

type Props = {
    onCategoryPress?: (handle: string, title: string) => void;
};

export default function CategoryScroller({ onCategoryPress }: Props) {
    const [categories, setCategories] = useState<{ title: string; handle: string }[]>([]);
    const [active, setActive] = useState(0);

    useEffect(() => {
        const loadCategories = async () => {
            try {
                const data = await fetchCategories();
                setCategories([{ title: 'Home', handle: '' }, ...data]); // Add Home manually
            } catch (error) {
                logger.error('Failed to load categories', error);
            }
        };
        loadCategories();
    }, []);

    return (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-row px-4">
            {categories.map((category, index) => (
                <Pressable
                    key={index}
                    onPress={() => {
                        setActive(index);
                        if (onCategoryPress && category.handle) {
                            onCategoryPress(category.handle, category.title);
                        }
                    }}
                    className="mr-4 pb-1"
                    style={active === index ? { borderBottomWidth: 2, borderColor: 'black' } : {}}
                >
                    <Text
                        className="text-base font-semibold"
                        style={{ color: active === index ? 'black' : 'gray' }}
                    >
                        {category.title}
                    </Text>
                </Pressable>
            ))}
        </ScrollView>
    );
}
