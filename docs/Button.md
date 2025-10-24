# Button Component
<!-- CHUNK_TYPE: component_overview -->
<!-- TAGS: button, react-native, ui-component, interactive, form -->
<!-- RELATED_COMPONENTS: TextInput, Card, Icon -->
<!-- RELATED_PATTERNS: form-submission, user-interaction, navigation -->

A versatile and customizable button component for React Native applications with multiple variants and styling options.

## Quick Reference
<!-- CHUNK_TYPE: quick_reference -->
<!-- TAGS: button, api, props, usage, variants -->

### Key Props
- `onPress` - Function called when button is pressed
- `children` - Button text or content
- `disabled` - Disable button interactions
- `leftIcon` / `rightIcon` - Add icons to button
- `backgroundColor` / `textColor` - Customize colors

### Button Variants
```tsx
import {Button, ButtonPrimary, ButtonSecondary, ButtonOutline, ButtonTransparent} from 'rn-base-component'

<Button onPress={handlePress}>Default Button</Button>
<ButtonPrimary onPress={handlePress}>Primary Action</ButtonPrimary>
<ButtonSecondary onPress={handlePress}>Secondary Action</ButtonSecondary>
```

## Features
<!-- CHUNK_TYPE: features -->
<!-- TAGS: button, features, capabilities, variants -->

- 🎨 **Multiple Variants** - Primary, Secondary, Outline, and Transparent button styles
- 🎯 **Flexible Styling** - Extensive customization options for colors, borders, and dimensions
- 🔗 **Icon Support** - Left and right icon placement capabilities
- ♿ **Accessibility Ready** - Built-in accessibility features
- 🎨 **Theme Integration** - Seamlessly integrates with the design system
- 🎮 **Touch Feedback** - Configurable opacity and press animations

## Installation
<!-- CHUNK_TYPE: installation -->
<!-- TAGS: button, installation, setup, npm, yarn -->

```bash
npm install rn-base-component
# or
yarn add rn-base-component
```

## Basic Usage
<!-- CHUNK_TYPE: basic_usage -->
<!-- TAGS: button, basic, example, getting-started -->
<!-- EXAMPLE_TYPE: basic -->
<!-- CONTEXT: Simple button with onPress handler -->

```tsx
import React from 'react'
import {Button} from 'rn-base-component'

export default function App() {
  return <Button onPress={() => console.log('Button pressed!')}>Click me</Button>
}
```

## Button Variants
<!-- CHUNK_TYPE: variants -->
<!-- TAGS: button, variants, primary, secondary, outline, transparent -->

### Primary Button
<!-- CHUNK_TYPE: variant_example -->
<!-- TAGS: button, primary, example -->
<!-- EXAMPLE_TYPE: variant -->
<!-- CONTEXT: Primary button for main actions -->

```tsx
import {ButtonPrimary} from 'rn-base-component'

<ButtonPrimary onPress={handlePress}>Primary Action</ButtonPrimary>
```

### Secondary Button
<!-- CHUNK_TYPE: variant_example -->
<!-- TAGS: button, secondary, example -->
<!-- EXAMPLE_TYPE: variant -->
<!-- CONTEXT: Secondary button for alternative actions -->

```tsx
import {ButtonSecondary} from 'rn-base-component'

<ButtonSecondary onPress={handlePress}>Secondary Action</ButtonSecondary>
```

### Outline Button
<!-- CHUNK_TYPE: variant_example -->
<!-- TAGS: button, outline, example -->
<!-- EXAMPLE_TYPE: variant -->
<!-- CONTEXT: Outline button for subtle actions -->

```tsx
import {ButtonOutline} from 'rn-base-component'

<ButtonOutline onPress={handlePress}>Outline Button</ButtonOutline>
```

### Transparent Button
<!-- CHUNK_TYPE: variant_example -->
<!-- TAGS: button, transparent, example -->
<!-- EXAMPLE_TYPE: variant -->
<!-- CONTEXT: Transparent button for minimal UI -->

```tsx
import {ButtonTransparent} from 'rn-base-component'

<ButtonTransparent onPress={handlePress}>Transparent Button</ButtonTransparent>
```

## Advanced Usage
<!-- CHUNK_TYPE: advanced_usage -->
<!-- TAGS: button, advanced, examples, icons, styling -->

### With Icons
<!-- CHUNK_TYPE: use_case -->
<!-- TAGS: button, icons, left-icon, right-icon, example -->
<!-- EXAMPLE_TYPE: advanced -->
<!-- CONTEXT: Adding icons to buttons for better UX -->
<!-- RELATED_COMPONENTS: Icon -->

```tsx
import React from 'react'
import {Button} from 'rn-base-component'
import {Icon} from 'react-native-vector-icons/MaterialIcons'

// Left icon for actions like "Add"
<Button
  leftIcon={<Icon name="add" size={20} color="white" />}
  onPress={handlePress}>
  Add Item
</Button>

// Right icon for navigation actions
<Button
  rightIcon={<Icon name="arrow-forward" size={20} color="white" />}
  onPress={handlePress}>
  Continue
</Button>
```

### Custom Styling

```tsx
;<Button
  backgroundColor="#ff6b6b"
  textColor="#ffffff"
  borderRadius={25}
  style={styles.customButton}
  textStyle={styles.customButtonText}
  onPress={handlePress}>
  Custom Button
</Button>

const styles = StyleSheet.create({
  customButton: {
    marginVertical: 10,
  },
  customButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
})
```

### Outline Variant

```tsx
<Button outline outlineColor="#007AFF" outlineWidth={2} textColor="#007AFF" onPress={handlePress}>
  Outlined Button
</Button>
```

### Disabled State

```tsx
<Button disabled disabledColor="#cccccc" onPress={handlePress}>
  Disabled Button
</Button>
```

## API Reference
<!-- CHUNK_TYPE: api_reference -->
<!-- TAGS: button, api, props, types, interface -->

### ButtonProps
<!-- CHUNK_TYPE: api_props -->
<!-- TAGS: button, props, typescript, interface -->

| Prop              | Type                   | Default                 | Description                             |
| ----------------- | ---------------------- | ----------------------- | --------------------------------------- |
| `textColor`       | `string`               | `theme.textColor`       | Color of the button text                |
| `backgroundColor` | `string`               | `theme.backgroundColor` | Background color of the button          |
| `disabled`        | `boolean`              | `false`                 | Disable interactions for the component  |
| `disabledColor`   | `string`               | `theme.disabledColor`   | Background color when disabled          |
| `outline`         | `boolean`              | `false`                 | Enable outline style                    |
| `outlineColor`    | `string`               | `theme.primaryBorder`   | Color of the outline border             |
| `outlineWidth`    | `number`               | `1`                     | Width of the outline border             |
| `borderRadius`    | `number`               | `theme.borderRadius`    | Custom border radius                    |
| `textSize`        | `number`               | `theme.fontSize`        | Size of the button text                 |
| `leftIcon`        | `ReactNode`            | `undefined`             | Icon to display on the left side        |
| `rightIcon`       | `ReactNode`            | `undefined`             | Icon to display on the right side       |
| `textProps`       | `TextProps`            | `undefined`             | Additional props for the text component |
| `textStyle`       | `StyleProp<TextStyle>` | `undefined`             | Custom style for the text               |
| `style`           | `StyleProp<ViewStyle>` | `undefined`             | Custom style for the container          |

### Inherited Props

The Button component also accepts all props from React Native's `TouchableOpacityProps`.

## Styling Guidelines

### Color Usage

- Use `backgroundColor` for the main button color
- Use `textColor` for text visibility and contrast
- Use `disabledColor` for accessibility in disabled states

### Size Consistency

- Button height is controlled by the theme
- Use `borderRadius` for consistent corner rounding
- Icon sizes should complement the button text size

### Accessibility

- Always provide meaningful button text
- Use appropriate contrast ratios
- Consider disabled states for user feedback

## Theme Integration

The Button component integrates with the theme system:

```tsx
// Theme configuration
const theme = {
  components: {
    Button: {
      backgroundColor: '#007AFF',
      textColor: '#FFFFFF',
      disabledColor: '#CCCCCC',
      borderRadius: 8,
      height: 44,
    },
  },
}
```

## Common Use Cases

### Form Actions

```tsx
;<View style={styles.buttonContainer}>
  <ButtonPrimary onPress={handleSubmit}>Submit</ButtonPrimary>
  <ButtonSecondary onPress={handleCancel}>Cancel</ButtonSecondary>
</View>

const styles = StyleSheet.create({
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
})
```

### Navigation Actions

```tsx
<Button rightIcon={<Icon name="arrow-forward" />} onPress={() => navigation.navigate('NextScreen')}>
  Continue
</Button>
```

### Loading States

```tsx
<Button disabled={isLoading} leftIcon={isLoading ? <ActivityIndicator /> : undefined} onPress={handleAction}>
  {isLoading ? 'Loading...' : 'Submit'}
</Button>
```

## Best Practices
<!-- CHUNK_TYPE: best_practices -->
<!-- TAGS: button, best-practices, guidelines, ux, accessibility -->

1. **Consistent Sizing** - Use theme values for consistent button heights
2. **Clear Labels** - Use descriptive text that clearly indicates the action
3. **Icon Placement** - Place icons logically (e.g., arrow-right for "Next")
4. **Loading States** - Provide visual feedback during async operations
5. **Accessibility** - Ensure sufficient color contrast and touch targets
6. **Disabled States** - Clearly indicate when buttons are not interactive

## Troubleshooting
<!-- CHUNK_TYPE: troubleshooting -->
<!-- TAGS: button, troubleshooting, issues, debugging, common-problems -->

### Common Issues
<!-- CHUNK_TYPE: troubleshooting_issues -->
<!-- TAGS: button, issues, debugging, solutions -->

**Button text not visible**
- Check color contrast between `textColor` and `backgroundColor`
- Ensure the theme colors are properly configured

**Icons not appearing**
- Verify icon components are properly imported
- Check icon props and styling

**Touch events not working**
- Ensure `onPress` prop is provided
- Check if button is disabled
- Verify no overlapping touchable components
