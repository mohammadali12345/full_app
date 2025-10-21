        // components/Banner.tsx
        import { View, Text, Image, TouchableOpacity } from 'react-native';

        export default function Banner({
            image,
            title,
            subtitle,
        }: {
            image: string;
            title: string;
            subtitle: string;
        }) {
            return (
            <TouchableOpacity activeOpacity={0.9} className="mb-4">
                <View
                style={{
                    borderRadius: 20,
                    overflow: 'hidden',
                    backgroundColor: '#f9f9f9',
                    shadowColor: '#000',
                    shadowOpacity: 0.1,
                    shadowRadius: 10,
                    elevation: 5,
                }}
                >
                <Image
                    source={{ uri: image }}
                    style={{ width: '100%', height: 180 }}
                    resizeMode="cover"
                />
        
                <View
                    style={{
                    position: 'absolute',
                    top: 20,
                    left: 20,
                    backgroundColor: 'rgba(0,0,0,0.4)',
                    padding: 8,
                    borderRadius: 10,
                    }}
                >
                    <Text style={{ color: 'white', fontSize: 18, fontWeight: 'bold' }}>
                    {title}
                    </Text>
                    <Text style={{ color: 'white', fontSize: 12 }}>
                    {subtitle}
                    </Text>
                </View>
                </View>
            </TouchableOpacity>
            );
        }
        console.log("🧩 Rendering Banner");