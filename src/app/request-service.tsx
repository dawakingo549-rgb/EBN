  import {
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from '@/components/native';
import { SERVICE_TYPES, isServiceType } from '@/lib/services';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useState } from 'react';

function firstParam(value: string | string[] | undefined, fallback: string) {
  if (Array.isArray(value)) return value[0] || fallback;
  return value || fallback;
}

export default function RequestServiceScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ service?: string | string[] }>();

  // Only accept a service from the shared list; anything else falls back to the
  // first one so the booking can always be matched to a technician.
  const requested = firstParam(params.service, '');
  const initialService = isServiceType(requested) ? requested : SERVICE_TYPES[0];

  const [deviceType, setDeviceType] = useState<string>(initialService);
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [problem, setProblem] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState('');

  function continueToSchedule() {
    if (!brand.trim()) {
      setError('Please enter the device brand.');
      return;
    }

    if (!problem.trim()) {
      setError('Please describe the problem with your device.');
      return;
    }

    setError('');

    router.push({
      pathname: '/schedule',
      params: {
        service: deviceType,
        brand: brand.trim(),
        model: model.trim(),
        problem: problem.trim(),
      },
    } as unknown as Href);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Pressable
            style={styles.backButton}
            onPress={() =>
              router.canGoBack()
                ? router.back()
                : router.replace('/service-details' as Href)
            }
          >
            <Text style={styles.backText}>‹</Text>
          </Pressable>
          <Text style={styles.headerTitle}>Request Service</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.steps}>
          <View style={styles.activeStep}>
            <Text style={styles.activeStepNumber}>1</Text>
          </View>
          <View style={styles.stepLine} />
          <View style={styles.inactiveStep}>
            <Text style={styles.inactiveStepNumber}>2</Text>
          </View>
          <View style={styles.stepLine} />
          <View style={styles.inactiveStep}>
            <Text style={styles.inactiveStepNumber}>3</Text>
          </View>
          <View style={styles.stepLine} />
          <View style={styles.inactiveStep}>
            <Text style={styles.inactiveStepNumber}>4</Text>
          </View>
        </View>

        <View style={styles.stepLabels}>
          <Text style={styles.stepLabel}>Device</Text>
          <Text style={styles.stepLabel}>Problem</Text>
          <Text style={styles.stepLabel}>Details</Text>
          <Text style={styles.stepLabel}>Review</Text>
        </View>

        <Text style={styles.sectionTitle}>Device Information</Text>

        <Text style={styles.label}>Device Type</Text>
        <Pressable
          style={styles.pickerButton}
          onPress={() => setPickerOpen(true)}
        >
          <Text style={styles.pickerText}>{deviceType}</Text>
          <Text style={styles.chevron}>⌄</Text>
        </Pressable>

        <Text style={styles.label}>Brand</Text>
        <TextInput
          value={brand}
          onChangeText={(value) => {
            setBrand(value);
            setError('');
          }}
          placeholder="e.g. Samsung"
          placeholderTextColor="#8491A5"
          style={styles.input}
          autoCapitalize="words"
        />

        <Text style={styles.label}>Model (Optional)</Text>
        <TextInput
          value={model}
          onChangeText={setModel}
          placeholder="e.g. UN55RU7100"
          placeholderTextColor="#8491A5"
          style={styles.input}
          autoCapitalize="characters"
        />

        <Text style={styles.label}>Describe the Problem</Text>
        <TextInput
          value={problem}
          onChangeText={(value) => {
            setProblem(value);
            setError('');
          }}
          placeholder="Tell us what is wrong with your device..."
          placeholderTextColor="#8491A5"
          style={[styles.input, styles.problemInput]}
          multiline
          textAlignVertical="top"
        />
        <Text style={styles.helperText}>
          Add details to help us prepare for your repair.
        </Text>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <Pressable style={styles.continueButton} onPress={continueToSchedule}>
          <Text style={styles.continueButtonText}>Continue to Schedule</Text>
        </Pressable>
      </ScrollView>

      <Modal
        visible={pickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setPickerOpen(false)}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Choose a device type</Text>

            {SERVICE_TYPES.map((type) => (
              <Pressable
                key={type}
                style={styles.option}
                onPress={() => {
                  setDeviceType(type);
                  setPickerOpen(false);
                }}
              >
                <Text
                  style={[
                    styles.optionText,
                    deviceType === type && styles.selectedOptionText,
                  ]}
                >
                  {type}
                </Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F8FC',
  },
  content: {
    flexGrow: 1,
    padding: 22,
    paddingBottom: 36,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 28,
  },
  backButton: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E0E8F2',
  },
  backText: {
    color: '#14284B',
    fontSize: 34,
    lineHeight: 40,
  },
  headerTitle: {
    color: '#14284B',
    fontSize: 23,
    fontWeight: '800',
  },
  headerSpacer: {
    width: 54,
  },
  steps: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  activeStep: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1768E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inactiveStep: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E7EDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeStepNumber: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
  },
  inactiveStepNumber: {
    color: '#8491A5',
    fontSize: 19,
    fontWeight: '800',
  },
  stepLine: {
    flex: 1,
    height: 3,
    backgroundColor: '#E0E8F2',
  },
  stepLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 48,
  },
  stepLabel: {
    width: 58,
    color: '#8491A5',
    fontSize: 13,
    textAlign: 'center',
  },
  sectionTitle: {
    color: '#14284B',
    fontSize: 23,
    fontWeight: '800',
    marginBottom: 26,
  },
  label: {
    color: '#344563',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 10,
    marginTop: 20,
  },
  pickerButton: {
    minHeight: 74,
    backgroundColor: '#FFFFFF',
    borderColor: '#E0E8F2',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerText: {
    color: '#344563',
    fontSize: 17,
  },
  chevron: {
    color: '#8491A5',
    fontSize: 24,
  },
  input: {
    minHeight: 74,
    backgroundColor: '#FFFFFF',
    borderColor: '#E0E8F2',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 20,
    color: '#14284B',
    fontSize: 17,
  },
  problemInput: {
    minHeight: 170,
    paddingTop: 20,
  },
  helperText: {
    color: '#8491A5',
    fontSize: 14,
    marginTop: 10,
  },
  errorText: {
    color: '#C62828',
    fontSize: 14,
    marginTop: 16,
  },
  continueButton: {
    minHeight: 58,
    backgroundColor: '#1768E8',
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
  },
  continueButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
  },
  modalTitle: {
    color: '#14284B',
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 12,
  },
  option: {
    minHeight: 52,
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#E9EEF5',
  },
  optionText: {
    color: '#344563',
    fontSize: 16,
  },
  selectedOptionText: {
    color: '#1768E8',
    fontWeight: '700',
  },
});