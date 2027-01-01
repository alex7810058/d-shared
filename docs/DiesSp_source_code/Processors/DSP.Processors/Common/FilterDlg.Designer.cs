namespace DSP.Processors.Common
{
    partial class FilterDlg
    {
        /// <summary>
        /// Required designer variable.
        /// </summary>
        private System.ComponentModel.IContainer components = null;

        /// <summary>
        /// Clean up any resources being used.
        /// </summary>
        /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
        protected override void Dispose(bool disposing)
        {
            if (disposing && (components != null))
            {
                components.Dispose();
            }
            base.Dispose(disposing);
        }

        #region Windows Form Designer generated code

        /// <summary>
        /// Required method for Designer support - do not modify
        /// the contents of this method with the code editor.
        /// </summary>
        private void InitializeComponent()
        {
            System.Windows.Forms.Label labelFilterMode;
            System.Windows.Forms.Label labelOrder;
            System.Windows.Forms.Label labelLowFreq;
            System.Windows.Forms.Label labelHighFreq;
            System.Windows.Forms.Label labelCenterFreq;
            System.Windows.Forms.Label labelWidth;
            System.Windows.Forms.Label labelFilterBandMode;
            System.Windows.Forms.Panel panelFilterType;
            System.Windows.Forms.Label labelFilterType;
            System.Windows.Forms.Panel panelButtons;
            this.cbFilterType = new System.Windows.Forms.ComboBox();
            this.cbFilterMode = new System.Windows.Forms.ComboBox();
            this.numOrder = new System.Windows.Forms.NumericUpDown();
            this.btCancel = new System.Windows.Forms.Button();
            this.btOK = new System.Windows.Forms.Button();
            this.numLowFreq = new System.Windows.Forms.NumericUpDown();
            this.numHighFreq = new System.Windows.Forms.NumericUpDown();
            this.panelBorder = new System.Windows.Forms.Panel();
            this.panelCenter = new System.Windows.Forms.Panel();
            this.numCenterFreq = new System.Windows.Forms.NumericUpDown();
            this.numBandWidth = new System.Windows.Forms.NumericUpDown();
            this.cbFilterBandMode = new System.Windows.Forms.ComboBox();
            this.panelBandMode = new System.Windows.Forms.Panel();
            labelFilterMode = new System.Windows.Forms.Label();
            labelOrder = new System.Windows.Forms.Label();
            labelLowFreq = new System.Windows.Forms.Label();
            labelHighFreq = new System.Windows.Forms.Label();
            labelCenterFreq = new System.Windows.Forms.Label();
            labelWidth = new System.Windows.Forms.Label();
            labelFilterBandMode = new System.Windows.Forms.Label();
            panelFilterType = new System.Windows.Forms.Panel();
            labelFilterType = new System.Windows.Forms.Label();
            panelButtons = new System.Windows.Forms.Panel();
            panelFilterType.SuspendLayout();
            ((System.ComponentModel.ISupportInitialize)(this.numOrder)).BeginInit();
            panelButtons.SuspendLayout();
            ((System.ComponentModel.ISupportInitialize)(this.numLowFreq)).BeginInit();
            ((System.ComponentModel.ISupportInitialize)(this.numHighFreq)).BeginInit();
            this.panelBorder.SuspendLayout();
            this.panelCenter.SuspendLayout();
            ((System.ComponentModel.ISupportInitialize)(this.numCenterFreq)).BeginInit();
            ((System.ComponentModel.ISupportInitialize)(this.numBandWidth)).BeginInit();
            this.panelBandMode.SuspendLayout();
            this.SuspendLayout();
            // 
            // labelFilterMode
            // 
            labelFilterMode.AutoSize = true;
            labelFilterMode.Location = new System.Drawing.Point(31, 36);
            labelFilterMode.Name = "labelFilterMode";
            labelFilterMode.Size = new System.Drawing.Size(45, 13);
            labelFilterMode.TabIndex = 2;
            labelFilterMode.Text = "Режим:";
            // 
            // labelOrder
            // 
            labelOrder.AutoSize = true;
            labelOrder.Location = new System.Drawing.Point(93, 64);
            labelOrder.Name = "labelOrder";
            labelOrder.Size = new System.Drawing.Size(100, 13);
            labelOrder.TabIndex = 4;
            labelOrder.Text = "Порядок фильтра:";
            // 
            // labelLowFreq
            // 
            labelLowFreq.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Bottom | System.Windows.Forms.AnchorStyles.Left)));
            labelLowFreq.AutoSize = true;
            labelLowFreq.Location = new System.Drawing.Point(19, 10);
            labelLowFreq.Name = "labelLowFreq";
            labelLowFreq.Size = new System.Drawing.Size(113, 13);
            labelLowFreq.TabIndex = 0;
            labelLowFreq.Text = "Нижн.частота среза:";
            // 
            // labelHighFreq
            // 
            labelHighFreq.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Bottom | System.Windows.Forms.AnchorStyles.Left)));
            labelHighFreq.AutoSize = true;
            labelHighFreq.Location = new System.Drawing.Point(23, 37);
            labelHighFreq.Name = "labelHighFreq";
            labelHighFreq.Size = new System.Drawing.Size(109, 13);
            labelHighFreq.TabIndex = 1;
            labelHighFreq.Text = "Верх.частота среза:";
            // 
            // labelCenterFreq
            // 
            labelCenterFreq.AutoSize = true;
            labelCenterFreq.Location = new System.Drawing.Point(3, 10);
            labelCenterFreq.Name = "labelCenterFreq";
            labelCenterFreq.Size = new System.Drawing.Size(131, 13);
            labelCenterFreq.TabIndex = 0;
            labelCenterFreq.Text = "Частота центра полосы:";
            // 
            // labelWidth
            // 
            labelWidth.AutoSize = true;
            labelWidth.Location = new System.Drawing.Point(5, 37);
            labelWidth.Name = "labelWidth";
            labelWidth.Size = new System.Drawing.Size(129, 13);
            labelWidth.TabIndex = 2;
            labelWidth.Text = "Относительная ширина:";
            // 
            // labelFilterBandMode
            // 
            labelFilterBandMode.AutoSize = true;
            labelFilterBandMode.Location = new System.Drawing.Point(23, 6);
            labelFilterBandMode.Name = "labelFilterBandMode";
            labelFilterBandMode.Size = new System.Drawing.Size(55, 13);
            labelFilterBandMode.TabIndex = 0;
            labelFilterBandMode.Text = "Задавать";
            // 
            // panelFilterType
            // 
            panelFilterType.Controls.Add(labelFilterType);
            panelFilterType.Controls.Add(this.cbFilterType);
            panelFilterType.Controls.Add(labelFilterMode);
            panelFilterType.Controls.Add(this.cbFilterMode);
            panelFilterType.Controls.Add(labelOrder);
            panelFilterType.Controls.Add(this.numOrder);
            panelFilterType.Dock = System.Windows.Forms.DockStyle.Top;
            panelFilterType.Location = new System.Drawing.Point(0, 0);
            panelFilterType.Name = "panelFilterType";
            panelFilterType.Size = new System.Drawing.Size(264, 88);
            panelFilterType.TabIndex = 0;
            // 
            // labelFilterType
            // 
            labelFilterType.AutoSize = true;
            labelFilterType.Location = new System.Drawing.Point(1, 9);
            labelFilterType.Name = "labelFilterType";
            labelFilterType.Size = new System.Drawing.Size(75, 13);
            labelFilterType.TabIndex = 0;
            labelFilterType.Text = "Тип фильтра:";
            // 
            // cbFilterType
            // 
            this.cbFilterType.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
            this.cbFilterType.Font = new System.Drawing.Font("Microsoft Sans Serif", 8.25F, System.Drawing.FontStyle.Regular, System.Drawing.GraphicsUnit.Point, ((byte)(204)));
            this.cbFilterType.FormattingEnabled = true;
            this.cbFilterType.Location = new System.Drawing.Point(82, 6);
            this.cbFilterType.Name = "cbFilterType";
            this.cbFilterType.Size = new System.Drawing.Size(164, 21);
            this.cbFilterType.TabIndex = 1;
            // 
            // cbFilterMode
            // 
            this.cbFilterMode.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
            this.cbFilterMode.Font = new System.Drawing.Font("Microsoft Sans Serif", 8.25F, System.Drawing.FontStyle.Regular, System.Drawing.GraphicsUnit.Point, ((byte)(204)));
            this.cbFilterMode.FormattingEnabled = true;
            this.cbFilterMode.Location = new System.Drawing.Point(82, 33);
            this.cbFilterMode.Name = "cbFilterMode";
            this.cbFilterMode.Size = new System.Drawing.Size(164, 21);
            this.cbFilterMode.TabIndex = 3;
            // 
            // numOrder
            // 
            this.numOrder.Location = new System.Drawing.Point(200, 62);
            this.numOrder.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
            this.numOrder.Name = "numOrder";
            this.numOrder.Size = new System.Drawing.Size(46, 20);
            this.numOrder.TabIndex = 5;
            this.numOrder.Value = new decimal(new int[] {
            3,
            0,
            0,
            0});
            // 
            // panelButtons
            // 
            panelButtons.Controls.Add(this.btCancel);
            panelButtons.Controls.Add(this.btOK);
            panelButtons.Dock = System.Windows.Forms.DockStyle.Bottom;
            panelButtons.Location = new System.Drawing.Point(0, 181);
            panelButtons.Name = "panelButtons";
            panelButtons.Size = new System.Drawing.Size(264, 41);
            panelButtons.TabIndex = 4;
            // 
            // btCancel
            // 
            this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
            this.btCancel.Location = new System.Drawing.Point(66, 5);
            this.btCancel.Name = "btCancel";
            this.btCancel.Size = new System.Drawing.Size(80, 26);
            this.btCancel.TabIndex = 1;
            this.btCancel.Text = "Отмена";
            this.btCancel.UseVisualStyleBackColor = true;
            // 
            // btOK
            // 
            this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
            this.btOK.Location = new System.Drawing.Point(166, 5);
            this.btOK.Name = "btOK";
            this.btOK.Size = new System.Drawing.Size(80, 26);
            this.btOK.TabIndex = 0;
            this.btOK.Text = "OK";
            this.btOK.UseVisualStyleBackColor = true;
            // 
            // numLowFreq
            // 
            this.numLowFreq.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Bottom | System.Windows.Forms.AnchorStyles.Left)));
            this.numLowFreq.DecimalPlaces = 1;
            this.numLowFreq.Location = new System.Drawing.Point(146, 8);
            this.numLowFreq.Maximum = new decimal(new int[] {
            100000,
            0,
            0,
            0});
            this.numLowFreq.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
            this.numLowFreq.Name = "numLowFreq";
            this.numLowFreq.Size = new System.Drawing.Size(100, 20);
            this.numLowFreq.TabIndex = 2;
            this.numLowFreq.Value = new decimal(new int[] {
            500,
            0,
            0,
            0});
            // 
            // numHighFreq
            // 
            this.numHighFreq.Anchor = ((System.Windows.Forms.AnchorStyles)((System.Windows.Forms.AnchorStyles.Bottom | System.Windows.Forms.AnchorStyles.Left)));
            this.numHighFreq.DecimalPlaces = 1;
            this.numHighFreq.Location = new System.Drawing.Point(146, 35);
            this.numHighFreq.Maximum = new decimal(new int[] {
            100000,
            0,
            0,
            0});
            this.numHighFreq.Minimum = new decimal(new int[] {
            10,
            0,
            0,
            0});
            this.numHighFreq.Name = "numHighFreq";
            this.numHighFreq.Size = new System.Drawing.Size(100, 20);
            this.numHighFreq.TabIndex = 3;
            this.numHighFreq.Value = new decimal(new int[] {
            500,
            0,
            0,
            0});
            // 
            // panelBorder
            // 
            this.panelBorder.Controls.Add(labelLowFreq);
            this.panelBorder.Controls.Add(this.numLowFreq);
            this.panelBorder.Controls.Add(labelHighFreq);
            this.panelBorder.Controls.Add(this.numHighFreq);
            this.panelBorder.Dock = System.Windows.Forms.DockStyle.Fill;
            this.panelBorder.Location = new System.Drawing.Point(0, 116);
            this.panelBorder.Name = "panelBorder";
            this.panelBorder.Size = new System.Drawing.Size(264, 65);
            this.panelBorder.TabIndex = 2;
            // 
            // panelCenter
            // 
            this.panelCenter.Controls.Add(labelCenterFreq);
            this.panelCenter.Controls.Add(this.numCenterFreq);
            this.panelCenter.Controls.Add(labelWidth);
            this.panelCenter.Controls.Add(this.numBandWidth);
            this.panelCenter.Dock = System.Windows.Forms.DockStyle.Fill;
            this.panelCenter.Location = new System.Drawing.Point(0, 116);
            this.panelCenter.Name = "panelCenter";
            this.panelCenter.Size = new System.Drawing.Size(264, 65);
            this.panelCenter.TabIndex = 3;
            // 
            // numCenterFreq
            // 
            this.numCenterFreq.DecimalPlaces = 1;
            this.numCenterFreq.Location = new System.Drawing.Point(146, 8);
            this.numCenterFreq.Maximum = new decimal(new int[] {
            100000,
            0,
            0,
            0});
            this.numCenterFreq.Minimum = new decimal(new int[] {
            10,
            0,
            0,
            0});
            this.numCenterFreq.Name = "numCenterFreq";
            this.numCenterFreq.Size = new System.Drawing.Size(100, 20);
            this.numCenterFreq.TabIndex = 1;
            this.numCenterFreq.Value = new decimal(new int[] {
            500,
            0,
            0,
            0});
            // 
            // numBandWidth
            // 
            this.numBandWidth.DecimalPlaces = 3;
            this.numBandWidth.Location = new System.Drawing.Point(146, 35);
            this.numBandWidth.Maximum = new decimal(new int[] {
            100000,
            0,
            0,
            0});
            this.numBandWidth.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            196608});
            this.numBandWidth.Name = "numBandWidth";
            this.numBandWidth.Size = new System.Drawing.Size(100, 20);
            this.numBandWidth.TabIndex = 3;
            this.numBandWidth.Value = new decimal(new int[] {
            1,
            0,
            0,
            0});
            // 
            // cbFilterBandMode
            // 
            this.cbFilterBandMode.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
            this.cbFilterBandMode.FormattingEnabled = true;
            this.cbFilterBandMode.Items.AddRange(new object[] {
            "Частоту центра и ширину",
            "Частоты границ"});
            this.cbFilterBandMode.Location = new System.Drawing.Point(82, 3);
            this.cbFilterBandMode.Name = "cbFilterBandMode";
            this.cbFilterBandMode.Size = new System.Drawing.Size(164, 21);
            this.cbFilterBandMode.TabIndex = 1;
            this.cbFilterBandMode.SelectedIndexChanged += new System.EventHandler(this.cbFilterMode_SelectedIndexChanged);
            // 
            // panelBandMode
            // 
            this.panelBandMode.Controls.Add(labelFilterBandMode);
            this.panelBandMode.Controls.Add(this.cbFilterBandMode);
            this.panelBandMode.Dock = System.Windows.Forms.DockStyle.Top;
            this.panelBandMode.Location = new System.Drawing.Point(0, 88);
            this.panelBandMode.Name = "panelBandMode";
            this.panelBandMode.Size = new System.Drawing.Size(264, 28);
            this.panelBandMode.TabIndex = 1;
            // 
            // FilterDlg
            // 
            this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
            this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
            this.BackColor = System.Drawing.SystemColors.Info;
            this.CancelButton = this.btCancel;
            this.ClientSize = new System.Drawing.Size(264, 222);
            this.Controls.Add(this.panelBorder);
            this.Controls.Add(this.panelCenter);
            this.Controls.Add(this.panelBandMode);
            this.Controls.Add(panelButtons);
            this.Controls.Add(panelFilterType);
            this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedToolWindow;
            this.KeyPreview = true;
            this.MaximizeBox = false;
            this.Name = "FilterDlg";
            this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
            this.Text = "Фильтрация";
            this.Load += new System.EventHandler(this.FilterDlg_Load);
            panelFilterType.ResumeLayout(false);
            panelFilterType.PerformLayout();
            ((System.ComponentModel.ISupportInitialize)(this.numOrder)).EndInit();
            panelButtons.ResumeLayout(false);
            ((System.ComponentModel.ISupportInitialize)(this.numLowFreq)).EndInit();
            ((System.ComponentModel.ISupportInitialize)(this.numHighFreq)).EndInit();
            this.panelBorder.ResumeLayout(false);
            this.panelBorder.PerformLayout();
            this.panelCenter.ResumeLayout(false);
            this.panelCenter.PerformLayout();
            ((System.ComponentModel.ISupportInitialize)(this.numCenterFreq)).EndInit();
            ((System.ComponentModel.ISupportInitialize)(this.numBandWidth)).EndInit();
            this.panelBandMode.ResumeLayout(false);
            this.panelBandMode.PerformLayout();
            this.ResumeLayout(false);

        }

        #endregion

        private System.Windows.Forms.ComboBox cbFilterMode;
        private System.Windows.Forms.NumericUpDown numOrder;
        private System.Windows.Forms.NumericUpDown numLowFreq;
        private System.Windows.Forms.NumericUpDown numHighFreq;
        private System.Windows.Forms.Button btCancel;
        private System.Windows.Forms.Button btOK;
        private System.Windows.Forms.Panel panelBorder;
        private System.Windows.Forms.Panel panelCenter;
        private System.Windows.Forms.NumericUpDown numCenterFreq;
        private System.Windows.Forms.NumericUpDown numBandWidth;
        private System.Windows.Forms.ComboBox cbFilterBandMode;
        private System.Windows.Forms.Panel panelBandMode;
        private System.Windows.Forms.ComboBox cbFilterType;



    }
}