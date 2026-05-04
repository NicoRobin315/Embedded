import { StyleSheet, View, TouchableOpacity, ScrollView, Alert, TextInput, Modal, ActivityIndicator, RefreshControl } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useState, useEffect } from 'react';
import { Ionicons } from '@expo/vector-icons';

// ENV variables
const ESP32_IP = process.env.EXPO_PUBLIC_ESP32_IP || '10.84.92.70';
const ESP32_PORT = process.env.EXPO_PUBLIC_ESP32_PORT || '80';

interface Alarm {
  id: string;
  hour: number;
  minute: number;
  hour12: number;
  ampm: 'AM' | 'PM';
}

export default function HomeScreen() {
  const [isHardwareConnected, setIsHardwareConnected] = useState(false);
  const [esp32Ip, setEsp32Ip] = useState(ESP32_IP);
  const [showIpModal, setShowIpModal] = useState(false);
  const [showTimeModal, setShowTimeModal] = useState(false);
  const [isAlarmRinging, setIsAlarmRinging] = useState(false);
  const [ringingAlarm, setRingingAlarm] = useState<Alarm | null>(null);
  const [isStoppingAlarm, setIsStoppingAlarm] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  
  const [alarms, setAlarms] = useState<Alarm[]>([
    { id: '1', hour: 7, minute: 0, hour12: 7, ampm: 'AM' },
    { id: '2', hour: 21, minute: 0, hour12: 9, ampm: 'PM' },
  ]);

  // Time picker state
  const [selectedHour12, setSelectedHour12] = useState(7);
  const [selectedMinute, setSelectedMinute] = useState(0);
  const [selectedAmPm, setSelectedAmPm] = useState<'AM' | 'PM'>('AM');

  const baseURL = `http://${esp32Ip}:${ESP32_PORT}`;

  useEffect(() => {
    checkHardwareConnection();
    // Check alarm status more frequently (every 2 seconds)
    const interval = setInterval(checkAlarmStatus, 2000);
    return () => clearInterval(interval);
  }, []);

  const convertTo24Hour = (hour12: number, ampm: 'AM' | 'PM'): number => {
    if (ampm === 'AM') return hour12 === 12 ? 0 : hour12;
    return hour12 === 12 ? 12 : hour12 + 12;
  };

  const convertTo12Hour = (hour24: number): { hour12: number; ampm: 'AM' | 'PM' } => {
    if (hour24 === 0) return { hour12: 12, ampm: 'AM' };
    if (hour24 < 12) return { hour12: hour24, ampm: 'AM' };
    if (hour24 === 12) return { hour12: 12, ampm: 'PM' };
    return { hour12: hour24 - 12, ampm: 'PM' };
  };

  const formatTimeDisplay = (hour12: number, minute: number, ampm: 'AM' | 'PM'): string => {
    return `${hour12}:${minute.toString().padStart(2, '0')} ${ampm}`;
  };

  const checkHardwareConnection = async () => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const response = await fetch(`${baseURL}/status`, { signal: controller.signal });
      clearTimeout(timeoutId);
      setIsHardwareConnected(response.ok);
      if (response.ok) {
        const text = await response.text();
        console.log('Status:', text);
        try {
          const data = JSON.parse(text);
          const ringing = data.alarmActive === true;
          setIsAlarmRinging(ringing);
          
          // Find which alarm is ringing based on the current time from ESP32
          if (ringing && data.currentHour !== undefined && data.currentMinute !== undefined) {
            const ringingAlarmObj = alarms.find(
              a => a.hour === data.currentHour && a.minute === data.currentMinute
            );
            setRingingAlarm(ringingAlarmObj || null);
          } else {
            setRingingAlarm(null);
          }
          
          console.log('Alarm active from status:', ringing);
        } catch (e) {
          console.log('Failed to parse JSON');
        }
      }
    } catch (error) {
      setIsHardwareConnected(false);
      console.log('Connection failed');
    }
  };

  const checkAlarmStatus = async () => {
    if (!isHardwareConnected) return;
    try {
      const response = await fetch(`${baseURL}/status`);
      if (response.ok) {
        const text = await response.text();
        console.log('Status check response:', text);
        try {
          const data = JSON.parse(text);
          const ringing = data.alarmActive === true;
          
          if (ringing !== isAlarmRinging) {
            console.log('Alarm state changed:', ringing ? 'RINGING' : 'STOPPED');
            setIsAlarmRinging(ringing);
            
            // Find which alarm is ringing
            if (ringing && data.currentHour !== undefined && data.currentMinute !== undefined) {
              const ringingAlarmObj = alarms.find(
                a => a.hour === data.currentHour && a.minute === data.currentMinute
              );
              setRingingAlarm(ringingAlarmObj || null);
            } else {
              setRingingAlarm(null);
            }
          }
        } catch (e) {
          console.log('Failed to parse JSON');
        }
      }
    } catch (error) {
      console.log('Failed to check alarm status');
    }
  };

  const stopAlarm = async () => {
    if (!isHardwareConnected) {
      Alert.alert('Error', 'Hardware not connected');
      return;
    }
    
    setIsStoppingAlarm(true);
    try {
      const url = `${baseURL}/stop-alarm`;
      console.log('Stopping alarm at:', url);
      const response = await fetch(url);
      const result = await response.text();
      console.log('Stop alarm response:', result);
      
      if (response.ok) {
        setIsAlarmRinging(false);
        setRingingAlarm(null);
        Alert.alert('Success', 'Alarm stopped');
      } else {
        Alert.alert('Error', 'Failed to stop alarm');
      }
    } catch (error) {
      console.error('Error stopping alarm:', error);
      Alert.alert('Error', 'Could not communicate with ESP32');
    } finally {
      setIsStoppingAlarm(false);
    }
  };

  const refreshStatus = async () => {
    setRefreshing(true);
    await checkHardwareConnection();
    await checkAlarmStatus();
    setRefreshing(false);
  };

  const sendAlarmToHardware = async (alarm: Alarm) => {
    if (!isHardwareConnected) return false;
    try {
      const url = `${baseURL}/set-alarm?hour=${alarm.hour}&minute=${alarm.minute}`;
      const response = await fetch(url);
      const result = await response.text();
      console.log('Set alarm response:', result);
      return response.ok;
    } catch (error) {
      console.error('Error setting alarm:', error);
      return false;
    }
  };

  const deleteAlarmFromHardware = async (alarm: Alarm) => {
    if (!isHardwareConnected) return;
    try {
      const url = `${baseURL}/delete-alarm?hour=${alarm.hour}&minute=${alarm.minute}`;
      const response = await fetch(url);
      const result = await response.text();
      console.log('Delete alarm response:', result);
    } catch (error) {
      console.error('Error deleting alarm:', error);
    }
  };

  const deleteAllAlarms = async () => {
    if (!isHardwareConnected) {
      Alert.alert('Error', 'Hardware not connected');
      return;
    }
    
    Alert.alert(
      'Delete All Alarms',
      'Are you sure you want to delete all alarms?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete All',
          style: 'destructive',
          onPress: async () => {
            try {
              const url = `${baseURL}/delete-all-alarms`;
              const response = await fetch(url);
              const result = await response.text();
              console.log('Delete all response:', result);
              
              if (response.ok) {
                setAlarms([]);
                Alert.alert('Success', 'All alarms deleted');
              }
            } catch (error) {
              Alert.alert('Error', 'Failed to delete alarms');
            }
          }
        }
      ]
    );
  };

  const addAlarm = async () => {
    const hour24 = convertTo24Hour(selectedHour12, selectedAmPm);
    
    const newAlarm: Alarm = {
      id: Date.now().toString(),
      hour: hour24,
      minute: selectedMinute,
      hour12: selectedHour12,
      ampm: selectedAmPm,
    };

    setAlarms([...alarms, newAlarm]);

    if (isHardwareConnected) {
      const success = await sendAlarmToHardware(newAlarm);
      if (success) {
        Alert.alert('Success', `Alarm set for ${formatTimeDisplay(selectedHour12, selectedMinute, selectedAmPm)}`);
      } else {
        Alert.alert('Error', 'Failed to set alarm on hardware');
      }
    } else {
      Alert.alert('Warning', 'Hardware not connected. Alarm saved locally only.');
    }

    setShowTimeModal(false);
  };

  const deleteAlarm = (id: string) => {
    Alert.alert('Delete', 'Remove this alarm?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const alarm = alarms.find(a => a.id === id);
          setAlarms(alarms.filter(a => a.id !== id));
          if (alarm && isHardwareConnected) {
            await deleteAlarmFromHardware(alarm);
          }
        }
      }
    ]);
  };

  const syncWithHardware = async () => {
    if (!isHardwareConnected) {
      setShowIpModal(true);
      return;
    }
    
    let synced = 0;
    for (const alarm of alarms) {
      const success = await sendAlarmToHardware(alarm);
      if (success) synced++;
    }
    Alert.alert('Synced', `${synced} alarm(s) synced with hardware`);
  };

  const connectToHardware = async () => {
    try {
      const response = await fetch(`${baseURL}/status`);
      if (response.ok) {
        setIsHardwareConnected(true);
        setShowIpModal(false);
        Alert.alert('Connected', `Connected to ESP32 at ${esp32Ip}`);
        await checkAlarmStatus();
        for (const alarm of alarms) {
          await sendAlarmToHardware(alarm);
        }
      } else {
        Alert.alert('Error', 'Cannot connect to ESP32');
      }
    } catch {
      Alert.alert('Error', 'Check IP address and WiFi connection');
    }
  };

  return (
    <ThemedView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <ThemedText style={styles.title}>alarms</ThemedText>
        <View style={styles.headerButtons}>
          <TouchableOpacity onPress={refreshStatus} style={styles.headerButton}>
            <Ionicons name="refresh-outline" size={22} color="#4CAF50" />
          </TouchableOpacity>
          <TouchableOpacity onPress={deleteAllAlarms} style={styles.headerButton}>
            <Ionicons name="trash-outline" size={22} color="#FF6B6B" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setShowIpModal(true)}>
            <Ionicons name="settings-outline" size={22} color="#888" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Status */}
      <TouchableOpacity onPress={checkHardwareConnection} style={styles.statusRow}>
        <View style={[styles.dot, isHardwareConnected && styles.dotGreen]} />
        <ThemedText style={styles.statusText}>
          {isHardwareConnected ? esp32Ip : 'offline'}
        </ThemedText>
      </TouchableOpacity>

      {/* Alarm Ringing Banner - Shows which alarm with prominent OFF button */}
      {isAlarmRinging && (
        <View style={styles.ringingBanner}>
          <View style={styles.ringingContent}>
            <View style={styles.ringingLeft}>
              <Ionicons name="notifications" size={28} color="#fff" />
              <View style={styles.ringingTextContainer}>
                <ThemedText style={styles.ringingLabel}>ALARM RINGING</ThemedText>
                <ThemedText style={styles.ringingTime}>
                  {ringingAlarm 
                    ? formatTimeDisplay(ringingAlarm.hour12, ringingAlarm.minute, ringingAlarm.ampm)
                    : 'Time not found'}
                </ThemedText>
              </View>
            </View>
            <TouchableOpacity 
              style={[styles.stopButton, isStoppingAlarm && styles.stopButtonDisabled]} 
              onPress={stopAlarm}
              disabled={isStoppingAlarm}
            >
              {isStoppingAlarm ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons name="stop-circle" size={24} color="#fff" />
                  <ThemedText style={styles.stopButtonText}>OFF</ThemedText>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Add Button */}
      <TouchableOpacity style={styles.addButton} onPress={() => setShowTimeModal(true)}>
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Alarm List */}
      <ScrollView 
        style={styles.list} 
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refreshStatus} />
        }
      >
        {alarms.length === 0 ? (
          <View style={styles.empty}>
            <ThemedText style={styles.emptyText}>no alarms</ThemedText>
          </View>
        ) : (
          alarms.map((alarm) => (
            <View key={alarm.id} style={styles.alarmItem}>
              <ThemedText style={styles.alarmTime}>
                {formatTimeDisplay(alarm.hour12, alarm.minute, alarm.ampm)}
              </ThemedText>
              <TouchableOpacity onPress={() => deleteAlarm(alarm.id)} style={styles.deleteButton}>
                <Ionicons name="trash-outline" size={20} color="#999" />
              </TouchableOpacity>
            </View>
          ))
        )}
      </ScrollView>

      {/* Sync Footer */}
      <TouchableOpacity 
        style={[styles.syncButton, !isHardwareConnected && styles.syncDisabled]}
        onPress={syncWithHardware}
      >
        <Ionicons name="sync" size={18} color="#fff" />
        <ThemedText style={styles.syncText}>sync</ThemedText>
      </TouchableOpacity>

      {/* Time Picker Modal */}
      <Modal visible={showTimeModal} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <ThemedText style={styles.modalTitle}>new alarm</ThemedText>
              <TouchableOpacity onPress={() => setShowTimeModal(false)}>
                <Ionicons name="close" size={22} color="#999" />
              </TouchableOpacity>
            </View>

            <View style={styles.pickerRow}>
              <View style={styles.pickerCol}>
                <ThemedText style={styles.pickerLabel}>hour</ThemedText>
                <ScrollView showsVerticalScrollIndicator={false} style={styles.pickerScroll}>
                  {[1,2,3,4,5,6,7,8,9,10,11,12].map((hour) => (
                    <TouchableOpacity
                      key={hour}
                      style={[styles.pickerItem, selectedHour12 === hour && styles.pickerSelected]}
                      onPress={() => setSelectedHour12(hour)}
                    >
                      <ThemedText style={[styles.pickerText, selectedHour12 === hour && styles.pickerTextSelected]}>
                        {hour}
                      </ThemedText>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <View style={styles.pickerCol}>
                <ThemedText style={styles.pickerLabel}>minute</ThemedText>
                <ScrollView showsVerticalScrollIndicator={false} style={styles.pickerScroll}>
                  {Array.from({ length: 60 }, (_, i) => i).map((min) => (
                    <TouchableOpacity
                      key={min}
                      style={[styles.pickerItem, selectedMinute === min && styles.pickerSelected]}
                      onPress={() => setSelectedMinute(min)}
                    >
                      <ThemedText style={[styles.pickerText, selectedMinute === min && styles.pickerTextSelected]}>
                        {min.toString().padStart(2, '0')}
                      </ThemedText>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <View style={styles.pickerCol}>
                <ThemedText style={styles.pickerLabel}>ampm</ThemedText>
                <View style={styles.ampmContainer}>
                  <TouchableOpacity
                    style={[styles.ampmItem, selectedAmPm === 'AM' && styles.pickerSelected]}
                    onPress={() => setSelectedAmPm('AM')}
                  >
                    <ThemedText style={[styles.pickerText, selectedAmPm === 'AM' && styles.pickerTextSelected]}>AM</ThemedText>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.ampmItem, selectedAmPm === 'PM' && styles.pickerSelected]}
                    onPress={() => setSelectedAmPm('PM')}
                  >
                    <ThemedText style={[styles.pickerText, selectedAmPm === 'PM' && styles.pickerTextSelected]}>PM</ThemedText>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            <TouchableOpacity style={styles.setButton} onPress={addAlarm}>
              <ThemedText style={styles.setButtonText}>set alarm</ThemedText>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* IP Modal */}
      <Modal visible={showIpModal} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <ThemedText style={styles.modalTitle}>connect</ThemedText>
              <TouchableOpacity onPress={() => setShowIpModal(false)}>
                <Ionicons name="close" size={22} color="#999" />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.input}
              value={esp32Ip}
              onChangeText={setEsp32Ip}
              placeholder="192.168.1.82"
              keyboardType="decimal-pad"
              placeholderTextColor="#ccc"
            />
            <TouchableOpacity style={styles.connectButton} onPress={connectToHardware}>
              <ThemedText style={styles.connectText}>connect</ThemedText>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerButtons: {
    flexDirection: 'row',
    gap: 16,
  },
  headerButton: {
    padding: 4,
  },
  title: {
    fontSize: 24,
    fontWeight: '300',
    color: '#000',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ccc',
  },
  dotGreen: {
    backgroundColor: '#4CAF50',
  },
  statusText: {
    fontSize: 12,
    color: '#888',
  },
  ringingBanner: {
    backgroundColor: '#FF4444',
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderRadius: 12,
    marginBottom: 20,
  },
  ringingContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  ringingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  ringingTextContainer: {
    flex: 1,
  },
  ringingLabel: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  ringingTime: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  stopButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  stopButtonDisabled: {
    opacity: 0.6,
  },
  stopButtonText: {
    color: '#FF4444',
    fontSize: 13,
    fontWeight: 'bold',
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#4CAF50',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 20,
  },
  list: {
    flex: 1,
  },
  alarmItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 0.5,
    borderBottomColor: '#eee',
  },
  alarmTime: {
    fontSize: 17,
    fontWeight: '400',
    color: '#000',
  },
  deleteButton: {
    padding: 6,
  },
  empty: {
    alignItems: 'center',
    paddingTop: 40,
  },
  emptyText: {
    color: '#ccc',
    fontSize: 14,
  },
  syncButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#4CAF50',
    padding: 12,
    borderRadius: 8,
    marginTop: 10,
    marginBottom: 20,
  },
  syncDisabled: {
    backgroundColor: '#e0e0e0',
  },
  syncText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    width: '90%',
    maxWidth: 360,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '500',
    color: '#000',
  },
  pickerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginBottom: 24,
  },
  pickerCol: {
    alignItems: 'center',
    flex: 1,
  },
  pickerLabel: {
    fontSize: 11,
    color: '#999',
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  pickerScroll: {
    height: 180,
    width: '100%',
  },
  pickerItem: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  pickerSelected: {
    backgroundColor: '#4CAF50',
  },
  pickerText: {
    fontSize: 18,
    color: '#aaa',
    fontWeight: '400',
  },
  pickerTextSelected: {
    color: '#fff',
    fontWeight: '500',
  },
  ampmContainer: {
    flexDirection: 'column',
    gap: 8,
    marginTop: 0,
  },
  ampmItem: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
    alignItems: 'center',
  },
  setButton: {
    backgroundColor: '#4CAF50',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  setButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  input: {
    borderWidth: 0.5,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 20,
    color: '#000',
  },
  connectButton: {
    backgroundColor: '#4CAF50',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  connectText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
});