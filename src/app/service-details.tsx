import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { DeviceIcon } from '@/components/DeviceIcon';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from '@/components/native';

function firstParam(value: string | string[] | undefined, fallback: string) {
  if (Array.isArray(value)) return value[0] || fallback;
  return value || fallback;
}

const problemsByService: Record<string, string[]> = {
  'TV Repair': ['No power', 'Screen issue', 'Sound problem', 'Remote not working'],
  Refrigerator: ['Not cooling', 'Leaking water', 'Making noise', 'Not starting'],
  'Washing Machine': ['Not draining', 'Not spinning', 'Leaking water', 'Not starting'],
  Microwave: ['Not heating', 'Turntable issue', 'Sparking', 'Buttons not working'],
  'Sound System': ['No sound', 'Distorted sound', 'Bluetooth issue', 'Not powering on'],
  'Other Electronics': ['Not powering on', 'Screen issue', 'Sound problem', 'Other issue'],
};

export default function ServiceDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    service?: string | string[];
    icon?: string | string[];
    symbol?: string | string[];
    detail?: string | string[];
  }>();

  const service = firstParam(params.service, 'Electronics Repair');
  const icon = firstParam(params.icon, '🛠️');
  const symbol = firstParam(params.symbol, 'tv');
  const serviceDetail = firstParam(params.detail, 'Professional repair and maintenance');
  const [isFavorite, setIsFavorite] = useState(false);
  const [selectedProblem, setSelectedProblem] = useState('');

  const problems = problemsByService[service] ?? [
    'Not powering on',
    'Performance issue',
    'Making unusual noises',
    'Other issue',
  ];

  const description =
    `Our technicians provide reliable ${service.toLowerCase()} ` +
    'repair using quality parts. Choose Request Service to schedule a visit.';

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Pressable
            style={styles.backButton}
            onPress={() =>
              router.canGoBack()
                ? router.back()
                : router.replace('/home' as Href)
            }
          >
            <Text style={styles.backText}>‹</Text>
          </Pressable>

          <Text style={styles.headerTitle}>Service Details</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.hero}>
          <DeviceIcon name={symbol} fallback={icon} size={84} color="#168DDF" />
          <Pressable
            style={styles.favoriteButton}
            onPress={() => setIsFavorite((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel={isFavorite ? 'Remove favorite' : 'Add favorite'}
          >
            <Text style={styles.favoriteText}>{isFavorite ? '♥' : '♡'}</Text>
          </Pressable>
        </View>

        <Text style={styles.title}>{service}</Text>
        <Text style={styles.subtitle}>{serviceDetail}</Text>

        <View style={styles.ratingRow}>
          <Text style={styles.stars}>★ ★ ★ ★ ★</Text>
          <Text style={styles.ratingText}>4.8 (1.2k reviews)</Text>
        </View>

        <View style={styles.benefits}>
          <Text style={styles.benefit}>✓ Experienced technicians</Text>
          <Text style={styles.benefit}>✓ Genuine parts</Text>
          <Text style={styles.benefit}>✓ Warranty included</Text>
        </View>

        <Text style={styles.sectionTitle}>Common Problems</Text>
        <View style={styles.problemList}>
          {problems.map((problem) => (
            <Pressable
              key={problem}
              style={[
                styles.problemChip,
                selectedProblem === problem && styles.selectedProblemChip,
              ]}
              onPress={() => setSelectedProblem(problem)}
            >
              <Text
                style={[
                  styles.problemText,
                  selectedProblem === problem && styles.selectedProblemText,
                ]}
              >
                {problem}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.sectionTitle}>Description</Text>
        <Text style={styles.description}>{description}</Text>

        <Pressable
          style={styles.requestButton}
          onPress={() =>
            router.push({
              pathname: '/request-service',
              params: {
                service,
                problem: selectedProblem,
              },
            } as unknown as Href)
          }
        >
          <Text style={styles.requestButtonText}>Request Service</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F8FC',
  },
  content: {
    paddingBottom: 32,
  },
  header: {
    minHeight: 76,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E0E8F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    color: '#14284B',
    fontSize: 34,
    lineHeight: 40,
  },
  headerTitle: {
    color: '#14284B',
    fontSize: 22,
    fontWeight: '800',
  },
  headerSpacer: {
    width: 54,
  },
  hero: {
    height: 280,
    marginTop: 12,
    backgroundColor: '#DCEAFF',
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroIcon: {
    fontSize: 96,
  },
  favoriteButton: {
    position: 'absolute',
    top: 18,
    right: 18,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoriteText: {
    color: '#1768E8',
    fontSize: 32,
  },
  title: {
    color: '#14284B',
    fontSize: 32,
    fontWeight: '800',
    marginTop: 28,
    paddingHorizontal: 22,
  },
  subtitle: {
    color: '#8491A5',
    fontSize: 17,
    marginTop: 6,
    paddingHorizontal: 22,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    paddingHorizontal: 22,
  },
  stars: {
    color: '#F5A623',
    fontSize: 17,
  },
  ratingText: {
    color: '#718096',
    fontSize: 15,
    marginLeft: 10,
  },
  benefits: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 22,
    marginTop: 22,
  },
  benefit: {
    color: '#1768E8',
    backgroundColor: '#E7F0FF',
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 15,
    overflow: 'hidden',
    fontSize: 14,
  },
  sectionTitle: {
    color: '#14284B',
    fontSize: 22,
    fontWeight: '800',
    marginTop: 30,
    marginBottom: 14,
    paddingHorizontal: 22,
  },
  problemList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 22,
  },
  problemChip: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E0E8F2',
    borderWidth: 1,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  selectedProblemChip: {
    backgroundColor: '#1768E8',
    borderColor: '#1768E8',
  },
  problemText: {
    color: '#64748B',
    fontSize: 14,
  },
  selectedProblemText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  description: {
    color: '#718096',
    fontSize: 16,
    lineHeight: 24,
    paddingHorizontal: 22,
  },
  requestButton: {
    minHeight: 58,
    marginHorizontal: 22,
    marginTop: 28,
    borderRadius: 18,
    backgroundColor: '#1768E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
});
